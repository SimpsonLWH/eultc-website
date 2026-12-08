import { Types } from "mongoose";
import { expect, it, vi } from "vitest";

import { PlayerModel } from "./models/player";
import { saveRankingPositions } from "./rankings";

vi.mock("./connection", () => ({ connectToDatabase: vi.fn() }));
vi.mock("./models/player", () => ({
  PlayerModel: { find: vi.fn(), updateMany: vi.fn(), bulkWrite: vi.fn() },
}));

it("does not shift the rank of a player who transferred in after reading the roster", async () => {
  const existing = { _id: new Types.ObjectId(), rankingPosition: 1 };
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
