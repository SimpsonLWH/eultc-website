import { expect, it, vi } from "vitest";

import { PlayerModel } from "./models/player";
import { migratePlayerSquads } from "./player-squad-migration";

it("backfills only missing squads and establishes scoped uniqueness before removing global uniqueness", async () => {
  const calls: string[] = [];
  const updateMany = vi.spyOn(PlayerModel.collection, "updateMany").mockImplementation(async () => {
    calls.push("backfill");
    return { acknowledged: true, modifiedCount: 2, matchedCount: 2, upsertedCount: 0, upsertedId: null };
  });
  const createIndex = vi.spyOn(PlayerModel.collection, "createIndex").mockImplementation(async () => {
    calls.push("create");
    return "squad_1_rankingPosition_1";
  });
  vi.spyOn(PlayerModel.collection, "indexes").mockResolvedValue([
    { name: "_id_", key: { _id: 1 } },
    { name: "rankingPosition_1", key: { rankingPosition: 1 }, unique: true },
    { name: "email_1", key: { email: 1 }, unique: true },
  ]);
  const dropIndex = vi.spyOn(PlayerModel.collection, "dropIndex").mockImplementation(async () => {
    calls.push("drop");
    return { ok: 1 };
  });
  try {
    await expect(migratePlayerSquads()).resolves.toBe(2);
    expect(updateMany).toHaveBeenCalledWith({ squad: { $exists: false } }, { $set: { squad: "male" } });
    expect(createIndex).toHaveBeenCalledWith({ squad: 1, rankingPosition: 1 }, { unique: true });
    expect(dropIndex).toHaveBeenCalledExactlyOnceWith("rankingPosition_1");
    expect(calls).toEqual(["backfill", "create", "drop"]);
  } finally {
    vi.restoreAllMocks();
  }
});
