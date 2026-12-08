import type { ClientSession } from "mongoose";

import { connectToDatabase } from "./connection";
import { PlayerModel } from "./models/player";
import { UserRoleModel } from "./models/user-role";
import {
  buildPositionUpdates,
  insertActivePlayer,
  type RankingAccount,
  type RankingPartition,
  type RankingPositionUpdate,
} from "@/lib/rankings/ranking";
import type { Squad } from "@/lib/rankings/squad";
import type { AddPlayerInput } from "@/lib/rankings/validate";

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

export async function addRankedPlayer(
  { name, email, squad, position }: AddPlayerInput,
  partition: RankingPartition
): Promise<void> {
  const expectedRoster = [...partition.active, ...partition.inactive, ...partition.admins];
  const rankingPosition = expectedRoster
    .reduce((highest, account) => Math.max(highest, account.rankingPosition), 0) + 1;

  await withRankingTransaction(async (session) => {
    const [player] = await PlayerModel.create(
      [{ name, email, squad, rankingPosition, isActive: true }],
      { session }
    );
    await UserRoleModel.findOneAndUpdate(
      { email },
      { $setOnInsert: { email, role: "player" } },
      { upsert: true, session }
    ).lean();

    const added = {
      id: String(player._id), name, email, squad, rankingPosition, isActive: true, isAdmin: false,
    };
    const active = insertActivePlayer(partition.active, added, position);
    await rewriteRankingPositions(session, [squad], buildPositionUpdates({ ...partition, active }), [...expectedRoster, added]);
  });
}

export class RankingRosterChangedError extends Error {
  constructor() {
    super("The squad roster changed while saving. Reload rankings and try again.");
  }
}

/**
 * Rewrite positions atomically in two phases to respect the unique index.
 */
export async function saveRankingPositions(
  squads: Squad[],
  updates: RankingPositionUpdate[],
  expectedRoster: RankingPositionUpdate[],
  transfer?: { playerId: string; from: Squad }
): Promise<void> {
  await withRankingTransaction((session) => rewriteRankingPositions(session, squads, updates, expectedRoster, transfer));
}

async function withRankingTransaction(run: (session: ClientSession) => Promise<void>): Promise<void> {
  const db = await connectToDatabase();
  const session = await db.startSession();
  try {
    await session.withTransaction(() => run(session));
  } finally {
    await session.endSession();
  }
}

async function rewriteRankingPositions(
  session: ClientSession,
  squads: Squad[],
  updates: RankingPositionUpdate[],
  expectedRoster: RankingPositionUpdate[],
  transfer?: { playerId: string; from: Squad }
): Promise<void> {
  const existingPlayers = await PlayerModel.find(
    { squad: { $in: squads } },
    { _id: 1, squad: 1, rankingPosition: 1, isActive: 1 },
    { session }
  ).lean();

  const expectedById = new Map(expectedRoster
    .filter(({ squad }) => squads.includes(squad))
    .map((player) => [player.id, player]));
  if (existingPlayers.length !== updates.length || existingPlayers.length !== expectedById.size ||
    existingPlayers.some(({ _id, squad, rankingPosition, isActive }) => {
      const expected = expectedById.get(String(_id));
      return !expected || expected.squad !== squad ||
        expected.rankingPosition !== rankingPosition || expected.isActive !== isActive;
    })) {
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
        { $inc: { rankingPosition: offset } },
        { session }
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
  const result = await PlayerModel.bulkWrite(writes, { ordered: true, session });
  if (result.matchedCount !== writes.length) {
    throw new RankingRosterChangedError();
  }
}
