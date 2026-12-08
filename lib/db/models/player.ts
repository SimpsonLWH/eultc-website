import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

import { SQUADS } from "../../rankings/squad";

export const squadRankingIndex = { squad: 1, rankingPosition: 1 } as const;

const playerSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    squad: { type: String, enum: SQUADS, required: true, default: "male" },
    rankingPosition: { type: Number, required: true, min: 1 },
    isActive: { type: Boolean, required: true, default: true },
  },
  { timestamps: true, collection: "players" }
);

playerSchema.index(squadRankingIndex, { unique: true });

export type Player = InferSchemaType<typeof playerSchema>;

// Reuse the model in development so Next.js reloads do not re-register its schema.
export const PlayerModel: Model<Player> =
  (models.Player as Model<Player> | undefined) ?? model<Player>("Player", playerSchema);
