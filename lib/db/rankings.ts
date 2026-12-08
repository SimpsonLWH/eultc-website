import { connectToDatabase } from "./connection";
import { PlayerModel } from "./models/player";
import { UserRoleModel } from "./models/user-role";
import type {
  RankingAccount,
  RankingPositionUpdate,
} from "@/lib/rankings/ranking";
import type { Squad } from "@/lib/rankings/squad";

// Resolve every roster row with its captain-account status in one consistent read.
export async function listRankingAccounts(squad?: Squad): Promise<RankingAccount[]> {
  await connectToDatabase();

  const [players, adminRoles] = await Promise.all([
    PlayerModel.find(squad ? { squad } : {}).sort({ rankingPosition: 1 }).lean(),
    UserRoleModel.find({ role: "admin" }).select({ email: 1 }).lean(),
  ]);
  const adminEmails = new Set(
    adminRoles.map((role) => role.email.trim().toLowerCase())
  );

  return players.map((player) => ({
    id: String(player._id),
    name: player.name,
    email: player.email,
    squad: player.squad,
    rankingPosition: player.rankingPosition,
    isActive: player.isActive,
    isAdmin: adminEmails.has(player.email.trim().toLowerCase()),
  }));
}

// Create the roster row before assigning it a final contiguous rank.
export async function createRankingPlayer(input: {
  name: string;
  email: string;
  squad: Squad;
  rankingPosition: number;
  isActive: boolean;
}) {
  await connectToDatabase();
  const player = await PlayerModel.create(input);
  return player.toObject();
}

// New roster members can sign in as players; existing admin roles are preserved.
export async function ensurePlayerRole(email: string) {
  await connectToDatabase();
  return UserRoleModel.findOneAndUpdate(
    { email: email.toLowerCase().trim() },
    {
      $setOnInsert: {
        email: email.toLowerCase().trim(),
        role: "player",
      },
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  ).lean();
}

export class RankingRosterChangedError extends Error {
  constructor() {
    super("The squad roster changed while saving. Reload rankings and try again.");
  }
}

/**
 * Rewrite all player positions in two phases so the unique index is safe.
 *
 * Concurrent captain saves are last-write-wins: each action reads the current
 * roster, applies one change, and writes the complete resulting order.
 */
export async function saveRankingPositions(
  squads: Squad[],
  updates: RankingPositionUpdate[],
  transfer?: { playerId: string; from: Squad }
): Promise<void> {
  await connectToDatabase();

  const scope = { squad: { $in: squads } };
  const existingPlayers = await PlayerModel.find(
    scope,
    { _id: 1, squad: 1, rankingPosition: 1 }
  ).lean();

  if (existingPlayers.length !== updates.length) {
    throw new RankingRosterChangedError();
  }

  const existingSquads = new Map(existingPlayers.map((player) => [String(player._id), player.squad]));
  const expectedSquad = (update: RankingPositionUpdate) =>
    transfer?.playerId === update.id ? transfer.from : update.squad;
  for (const update of updates) {
    if (!squads.includes(update.squad) || existingSquads.get(update.id) !== expectedSquad(update)) {
      throw new RankingRosterChangedError();
    }
    existingSquads.delete(update.id);
  }

  if (updates.length === 0) {
    return;
  }

  // Shift only the roster that the final writes are going to restore.
  const maxPosition = existingPlayers.reduce(
    (highest, player) => Math.max(highest, player.rankingPosition),
    0
  );
  const offset = maxPosition + updates.length + 1;
  for (const squad of squads) {
    const ids = existingPlayers.filter((player) => player.squad === squad).map((player) => player._id);
    if (ids.length) {
      await PlayerModel.updateMany(
        { squad, _id: { $in: ids } },
        { $inc: { rankingPosition: offset } }
      );
    }
  }

  const writes = updates.map((update) => ({
    updateOne: {
      filter: { _id: update.id, squad: expectedSquad(update) },
      update: {
        $set: {
          ...(transfer?.playerId === update.id ? { squad: update.squad } : {}),
          rankingPosition: update.rankingPosition,
          isActive: update.isActive,
        },
      },
    },
  }));
  let result;
  try {
    result = await PlayerModel.bulkWrite(writes, { ordered: true });
  } catch (error) {
    // A single retry repairs a transient write failure after the temporary shift.
    try {
      result = await PlayerModel.bulkWrite(writes, { ordered: true });
    } catch {
      throw error;
    }
  }
  if (result.matchedCount !== writes.length) {
    throw new RankingRosterChangedError();
  }
}
