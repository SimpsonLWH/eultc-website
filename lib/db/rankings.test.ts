import type mongoose from "mongoose";
import { Types } from "mongoose";
import { beforeEach, expect, it, vi } from "vitest";

import { addPlayerAction, movePlayerAction } from "@/app/rankings/actions";
import { connectToDatabase } from "./connection";
import { PlayerModel } from "./models/player";
import { saveRankingPositions } from "./rankings";

const { createPlayer, upsertRole, listRankingAccounts } = vi.hoisted(() => ({
  createPlayer: vi.fn(),
  upsertRole: vi.fn(),
  listRankingAccounts: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireAdmin: vi.fn() }));
vi.mock("@/lib/db", async () => ({
  ...await import("./rankings"),
  listRankingAccounts,
  getUserRoleByEmail: vi.fn(),
}));
vi.mock("./connection", () => ({ connectToDatabase: vi.fn() }));
vi.mock("./models/player", () => ({
  PlayerModel: { create: createPlayer, find: vi.fn(), updateMany: vi.fn(), bulkWrite: vi.fn() },
}));
vi.mock("./models/user-role", () => ({
  UserRoleModel: { findOneAndUpdate: upsertRole },
}));

const session = {
  withTransaction: vi.fn((fn: () => Promise<void>) => fn()),
  endSession: vi.fn(),
};

function rosterSnapshot(players: { _id: Types.ObjectId; squad: "male" | "female"; rankingPosition: number }[]) {
  return players.map(({ _id, ...player }) => ({ ...player, id: String(_id), isActive: true }));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(connectToDatabase).mockResolvedValue({
    startSession: async () => session,
  } as unknown as typeof mongoose);
  vi.mocked(PlayerModel.bulkWrite).mockImplementation(async (writes) =>
    ({ matchedCount: writes.length }) as Awaited<ReturnType<typeof PlayerModel.bulkWrite>>
  );
});

it("rolls back a failed player add and allows the same email to be retried", async () => {
  const form = new FormData();
  const email = "new-player@example.test";
  form.set("name", "New Player");
  form.set("email", email);
  form.set("squad", "female");
  const id = new Types.ObjectId();
  const players: { _id: Types.ObjectId; name: string; email: string; squad: string; rankingPosition: number; isActive: boolean }[] = [];
  const roles: string[] = [];
  listRankingAccounts.mockImplementation(async () => players.map((player) => ({
    ...player, id: String(player._id), isAdmin: false,
  })));
  createPlayer.mockImplementation(async (input) => {
    const player = { ...(Array.isArray(input) ? input[0] : input), _id: id };
    players.push(player);
    return [player];
  });
  upsertRole.mockImplementation(({ email }) => ({
    lean: async () => { roles.push(email); },
  }));
  vi.mocked(PlayerModel.find).mockReturnValue({
    lean: async () => players,
  } as unknown as ReturnType<typeof PlayerModel.find>);
  vi.mocked(PlayerModel.bulkWrite).mockResolvedValueOnce(
    { matchedCount: 0 } as Awaited<ReturnType<typeof PlayerModel.bulkWrite>>
  );
  session.withTransaction.mockImplementationOnce(async (fn) => {
    const playerCount = players.length;
    const roleCount = roles.length;
    try {
      await fn();
    } catch (error) {
      players.length = playerCount;
      roles.length = roleCount;
      throw error;
    }
  });
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    expect(await addPlayerAction(null, form)).toEqual(expect.objectContaining({
      error: expect.stringMatching(/roster changed/i),
    }));
    expect(players).toEqual([]);
    expect(roles).toEqual([]);
    expect(createPlayer).toHaveBeenCalledWith([expect.objectContaining({ email })], { session });
    expect(upsertRole).toHaveBeenCalledWith(
      { email }, { $setOnInsert: { email, role: "player" } }, { upsert: true, session }
    );
    expect(PlayerModel.bulkWrite).toHaveBeenCalledWith(expect.anything(), { ordered: true, session });
    expect(await addPlayerAction(null, form)).toMatchObject({ message: "Player added." });
    expect(players).toHaveLength(1);
    expect(roles).toEqual([email]);
  } finally {
    logged.mockRestore();
  }
});

it("keeps the old squad at ranks 1 and 2 when a stale save is rejected after writes start", async () => {
  const first = { _id: new Types.ObjectId(), squad: "male" as const, rankingPosition: 1, isActive: true };
  const moved = { _id: new Types.ObjectId(), squad: "male" as const, rankingPosition: 2, isActive: true };
  const last = { _id: new Types.ObjectId(), squad: "male" as const, rankingPosition: 3, isActive: true };
  const stored = [{ ...first }, { ...moved, squad: "female", rankingPosition: 1 }, { ...last, rankingPosition: 2 }];
  vi.mocked(PlayerModel.find).mockReturnValue({
    lean: async () => [first, moved, last],
  } as unknown as ReturnType<typeof PlayerModel.find>);
  session.withTransaction.mockImplementationOnce(async (fn) => {
    const before = stored.map((player) => ({ ...player }));
    try {
      await fn();
    } catch (error) {
      stored.splice(0, stored.length, ...before);
      throw error;
    }
  });
  vi.mocked(PlayerModel.updateMany).mockImplementation((filter, update) => {
    const { squad: shiftedSquad } = filter as unknown as { squad: string };
    for (const player of stored.filter(({ squad }) => squad === shiftedSquad)) {
      player.rankingPosition += Number((update as { $inc: { rankingPosition: number } }).$inc.rankingPosition);
    }
    return undefined as unknown as ReturnType<typeof PlayerModel.updateMany>;
  });
  vi.mocked(PlayerModel.bulkWrite).mockImplementation(async (writes) => {
    let matchedCount = 0;
    for (const write of writes) {
      if (!("updateOne" in write)) continue;
      const { filter, update } = write.updateOne;
      const player = stored.find(({ _id, squad }) => String(_id) === filter._id && squad === filter.squad);
      if (!player) continue;
      Object.assign(player, (update as { $set: object }).$set);
      matchedCount++;
    }
    return { matchedCount } as Awaited<ReturnType<typeof PlayerModel.bulkWrite>>;
  });

  await expect(saveRankingPositions(["male"], [first, moved, last].map((player) => ({
    id: String(player._id),
    squad: "male",
    rankingPosition: player.rankingPosition,
    isActive: true,
  })), rosterSnapshot([first, moved, last]))).rejects.toThrow(/roster changed/i);
  expect(stored.filter(({ squad }) => squad === "male").map(({ rankingPosition }) => rankingPosition)).toEqual([1, 2]);
  expect(stored[1]).toMatchObject({ squad: "female", rankingPosition: 1 });
  expect(PlayerModel.find).toHaveBeenCalledWith(expect.anything(), expect.anything(), { session });
  expect(PlayerModel.updateMany).toHaveBeenCalledWith(expect.anything(), expect.anything(), { session });
  expect(PlayerModel.bulkWrite).toHaveBeenCalledWith(expect.anything(), { ordered: true, session });
  expect(session.endSession).toHaveBeenCalledOnce();
});

it("does not shift the rank of a player who transferred in after reading the roster", async () => {
  const existing = { _id: new Types.ObjectId(), squad: "male" as const, rankingPosition: 1, isActive: true };
  const incoming = { _id: new Types.ObjectId(), rankingPosition: 2 };
  vi.mocked(PlayerModel.find).mockReturnValue({
    lean: async () => [existing],
  } as unknown as ReturnType<typeof PlayerModel.find>);
  vi.mocked(PlayerModel.updateMany).mockImplementation((filter, update) => {
    const ids = (filter as { _id?: { $in: Types.ObjectId[] } })._id?.$in;
    if (!ids || ids.includes(incoming._id)) {
      incoming.rankingPosition += Number((update as { $inc: { rankingPosition: number } }).$inc.rankingPosition);
    }
    return undefined as unknown as ReturnType<typeof PlayerModel.updateMany>;
  });

  await saveRankingPositions(["male"], [
    { id: String(existing._id), squad: "male", rankingPosition: 1, isActive: true },
  ], rosterSnapshot([existing]));

  expect(incoming.rankingPosition).toBe(2);
});

it("rejects a stale ranking write without undoing a completed squad transfer", async () => {
  const snapshot = { _id: new Types.ObjectId(), squad: "male" as const, rankingPosition: 1, isActive: true };
  const stored = { ...snapshot, isActive: true };
  vi.mocked(PlayerModel.find).mockReturnValue({
    lean: async () => [snapshot],
  } as unknown as ReturnType<typeof PlayerModel.find>);
  vi.mocked(PlayerModel.updateMany).mockImplementation(() => {
    Object.assign(stored, { squad: "female", rankingPosition: 2 });
    return Promise.resolve({ matchedCount: 0 }) as unknown as ReturnType<typeof PlayerModel.updateMany>;
  });
  vi.mocked(PlayerModel.bulkWrite).mockImplementation(async (writes) => {
    let matchedCount = 0;
    for (const write of writes) {
      if (!("updateOne" in write)) continue;
      const { filter, update } = write.updateOne;
      if (filter.squad !== undefined && filter.squad !== stored.squad) continue;
      Object.assign(stored, (update as { $set: object }).$set);
      matchedCount++;
    }
    return { matchedCount } as Awaited<ReturnType<typeof PlayerModel.bulkWrite>>;
  });

  const outcome = await saveRankingPositions(["male"], [
    { id: String(snapshot._id), squad: "male", rankingPosition: 1, isActive: true },
  ], rosterSnapshot([snapshot])).catch((error: unknown) => error);

  expect(stored).toMatchObject({ squad: "female", rankingPosition: 2 });
  expect(outcome).toEqual(expect.objectContaining({ message: expect.stringMatching(/roster changed/i) }));
});

it("only changes the squad for the explicitly transferred player", async () => {
  const player = { _id: new Types.ObjectId(), squad: "male" as const, rankingPosition: 1, isActive: true };
  const teammate = { _id: new Types.ObjectId(), squad: "female" as const, rankingPosition: 1, isActive: true };
  vi.mocked(PlayerModel.find).mockReturnValue({
    lean: async () => [player, teammate],
  } as unknown as ReturnType<typeof PlayerModel.find>);

  await saveRankingPositions(["male", "female"], [
    { id: String(teammate._id), squad: "female", rankingPosition: 1, isActive: true },
    { id: String(player._id), squad: "female", rankingPosition: 2, isActive: true },
  ], rosterSnapshot([player, teammate]), { playerId: String(player._id), from: "male" });

  expect(PlayerModel.bulkWrite).toHaveBeenCalledWith([
    { updateOne: { filter: { _id: String(teammate._id), squad: "female" }, update: { $set: { rankingPosition: 1, isActive: true } } } },
    { updateOne: { filter: { _id: String(player._id), squad: "male" }, update: { $set: { squad: "female", rankingPosition: 2, isActive: true } } } },
  ], { ordered: true, session });
});

it.each([
  { rankingPosition: 1, isActive: false },
  { rankingPosition: 3, isActive: true },
])("rejects a move based on a stale same-squad roster (%o)", async (change) => {
  const snapshot = [1, 2, 3].map((rankingPosition) => ({
    id: String(new Types.ObjectId()), squad: "male", rankingPosition, isActive: true, isAdmin: false,
  }));
  listRankingAccounts.mockResolvedValue(snapshot);
  const stored = snapshot.map((player, i) => ({
    ...player,
    ...(i === 0 ? change : {}),
    ...(i === 2 && change.rankingPosition === 3 ? { rankingPosition: 1 } : {}),
    _id: new Types.ObjectId(player.id),
  }));
  vi.mocked(PlayerModel.find).mockReturnValue({
    lean: async () => stored,
  } as unknown as ReturnType<typeof PlayerModel.find>);

  const form = new FormData();
  form.set("playerId", snapshot[1].id);
  form.set("direction", "down");
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    expect(await movePlayerAction(null, form)).toEqual({
      error: expect.stringMatching(/roster changed/i),
    });
    expect(PlayerModel.updateMany).not.toHaveBeenCalled();
    expect(PlayerModel.bulkWrite).not.toHaveBeenCalled();
  } finally {
    logged.mockRestore();
  }
});
