import { Types } from "mongoose";
import { beforeEach, expect, it, vi } from "vitest";

import { PlayerModel } from "./models/player";
import { saveRankingPositions } from "./rankings";

vi.mock("./connection", () => ({ connectToDatabase: vi.fn() }));
vi.mock("./models/player", () => ({
  PlayerModel: { find: vi.fn(), updateMany: vi.fn(), bulkWrite: vi.fn() },
}));

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(PlayerModel.bulkWrite).mockImplementation(async (writes) =>
    ({ matchedCount: writes.length }) as Awaited<ReturnType<typeof PlayerModel.bulkWrite>>
  );
});

it("does not shift the rank of a player who transferred in after reading the roster", async () => {
  const existing = { _id: new Types.ObjectId(), squad: "male", rankingPosition: 1 };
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
  ]);

  expect(incoming.rankingPosition).toBe(2);
});

it("rejects a stale ranking write without undoing a completed squad transfer", async () => {
  const snapshot = { _id: new Types.ObjectId(), squad: "male", rankingPosition: 1 };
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
  ]).catch((error: unknown) => error);

  expect(stored).toMatchObject({ squad: "female", rankingPosition: 2 });
  expect(outcome).toEqual(expect.objectContaining({ message: expect.stringMatching(/roster changed/i) }));
});

it("only changes the squad for the explicitly transferred player", async () => {
  const player = { _id: new Types.ObjectId(), squad: "male", rankingPosition: 1 };
  const teammate = { _id: new Types.ObjectId(), squad: "female", rankingPosition: 1 };
  vi.mocked(PlayerModel.find).mockReturnValue({
    lean: async () => [player, teammate],
  } as unknown as ReturnType<typeof PlayerModel.find>);

  await saveRankingPositions(["male", "female"], [
    { id: String(teammate._id), squad: "female", rankingPosition: 1, isActive: true },
    { id: String(player._id), squad: "female", rankingPosition: 2, isActive: true },
  ], { playerId: String(player._id), from: "male" });

  expect(PlayerModel.bulkWrite).toHaveBeenCalledWith([
    { updateOne: { filter: { _id: String(teammate._id), squad: "female" }, update: { $set: { rankingPosition: 1, isActive: true } } } },
    { updateOne: { filter: { _id: String(player._id), squad: "male" }, update: { $set: { squad: "female", rankingPosition: 2, isActive: true } } } },
  ], { ordered: true });
});
