import mongoose from "mongoose";

import { connectToDatabase } from "./connection";
import { PlayerModel } from "./models/player";
import { listRankingAccounts } from "./rankings";
import { partitionRankingAccounts } from "@/lib/rankings/ranking";
import type { Squad } from "@/lib/rankings/squad";

// Return active roster players only; captain accounts stay outside member rankings.
export async function listRankings(squad: Squad = "male") {
  const accounts = await listRankingAccounts(squad);
  return partitionRankingAccounts(accounts).active;
}

// Availability and team workflows should treat deactivated members as absent.
export async function getActivePlayerById(id: string) {
  await connectToDatabase();
  if (!mongoose.isValidObjectId(id)) {
    return null;
  }
  return PlayerModel.findOne({ _id: id, isActive: true }).lean();
}

// Normalize email before lookup so callers may pass mixed-case addresses.
export async function getPlayerByEmail(email: string) {
  await connectToDatabase();
  return PlayerModel.findOne({ email: email.toLowerCase().trim() }).lean();
}
