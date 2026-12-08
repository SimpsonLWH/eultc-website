import { PlayerModel, squadRankingIndex } from "./models/player";

export async function migratePlayerSquads(): Promise<number> {
  const players = PlayerModel.collection;
  const result = await players.updateMany(
    { squad: { $exists: false } },
    { $set: { squad: "male" } }
  );

  // Install the replacement before removing the old uniqueness guarantee.
  await players.createIndex(squadRankingIndex, { unique: true });
  for (const index of await players.indexes()) {
    if (
      index.name &&
      index.unique &&
      index.key.rankingPosition === 1 &&
      Object.keys(index.key).length === 1
    ) {
      await players.dropIndex(index.name);
    }
  }
  return result.modifiedCount;
}
