import { beforeEach, expect, it, vi } from "vitest";

import { listPublicNextMatchdayFixtures } from "./fixtures";
import { FixtureModel } from "./models/fixture";

vi.mock("./connection", () => ({ connectToDatabase: vi.fn() }));
vi.mock("./models/fixture", () => ({
  FixtureModel: { find: vi.fn(), findOne: vi.fn() },
}));

const now = new Date("2026-03-29T12:00:00Z");
const kickoff = new Date("2026-03-29T18:00:00Z");
const status = { $nin: ["draft", "cancelled"] };

beforeEach(() => vi.resetAllMocks());

it("fetches the next published kickoff and bounds the public rows to its London day across the BST switch", async () => {
  const rows = [{ date: kickoff }, { date: new Date("2026-03-29T10:00:00Z") }];
  const first = { sort: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(), lean: vi.fn().mockResolvedValue({ date: kickoff }) };
  const second = { sort: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(), lean: vi.fn().mockResolvedValue(rows) };
  vi.mocked(FixtureModel.findOne).mockReturnValue(first as unknown as ReturnType<typeof FixtureModel.findOne>);
  vi.mocked(FixtureModel.find).mockReturnValue(second as unknown as ReturnType<typeof FixtureModel.find>);

  expect(await listPublicNextMatchdayFixtures(now)).toEqual(rows);
  expect(FixtureModel.findOne).toHaveBeenCalledExactlyOnceWith({ status, date: { $gte: now } });
  expect(first.sort).toHaveBeenCalledWith({ date: 1 });
  expect(first.select).toHaveBeenCalledWith({ _id: 0, date: 1 });
  expect(FixtureModel.find).toHaveBeenCalledExactlyOnceWith({
    status,
    date: { $gte: new Date("2026-03-29T00:00:00Z"), $lt: new Date("2026-03-29T23:00:00Z") },
  });
  expect(second.select).toHaveBeenCalledWith({ _id: 0, date: 1, status: 1, gender: 1, teamNumber: 1, opponent: 1, venue: 1, homeOrAway: 1 });
});

it("does not read any matchday if no published kickoff is upcoming", async () => {
  const first = { sort: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(), lean: vi.fn().mockResolvedValue(null) };
  vi.mocked(FixtureModel.findOne).mockReturnValue(first as unknown as ReturnType<typeof FixtureModel.findOne>);

  expect(await listPublicNextMatchdayFixtures(now)).toEqual([]);
  expect(FixtureModel.find).not.toHaveBeenCalled();
});
