import { Types } from "mongoose";
import { expect, it, vi } from "vitest";

import { updateFixture, type FixtureInput } from "./fixtures";
import { FixtureModel } from "./models/fixture";

vi.mock("./connection", () => ({ connectToDatabase: async () => {} }));

it("rejects an older fixture save without undoing a concurrent signup close", async () => {
  const id = new Types.ObjectId();
  const input = {
    opponent: "Aberdeen",
    date: new Date("2027-06-30T13:00:00Z"),
    venue: "Meadows",
    homeOrAway: "home",
    gender: "male",
    teamNumber: 1,
    availabilityDeadline: new Date("2027-06-29T19:00:00Z"),
    status: "open",
  } as const;
  const revision = 0;
  let stored: FixtureInput & { _id: Types.ObjectId; __v: number } = { ...input, _id: id, __v: revision };
  let releaseOlderSave!: () => void;
  const closed = new Promise<void>((resolve) => { releaseOlderSave = resolve; });
  const read = vi.spyOn(FixtureModel, "findById").mockImplementation(() => ({
    lean: async () => ({ ...stored }),
  }) as never);
  const write = vi.spyOn(FixtureModel, "findOneAndUpdate").mockImplementation((filter, update) => {
    const revisionFilter = (filter as unknown as { __v?: number })?.__v;
    const { $set, $inc } = update as { $set: Partial<FixtureInput>; $inc?: { __v: number } };
    return {
      lean: async () => {
        if ($set.venue === "Updated venue") await closed;
        if (revisionFilter !== undefined && revisionFilter !== stored.__v) return null;
        stored = { ...stored, ...$set, __v: stored.__v + ($inc?.__v ?? 0) };
        if (stored.status === "closed") releaseOlderSave();
        return { ...stored };
      },
    } as never;
  });

  try {
    const olderSave = updateFixture(String(id), { ...input, venue: "Updated venue" }, revision);
    const close = updateFixture(String(id), { ...input, status: "closed" }, revision);

    await expect(close).resolves.toMatchObject({ status: "closed" });
    await expect(olderSave).rejects.toThrow("This fixture changed after you opened it.");
    expect(stored).toMatchObject({ status: "closed", venue: "Meadows" });
  } finally {
    read.mockRestore();
    write.mockRestore();
  }
});
