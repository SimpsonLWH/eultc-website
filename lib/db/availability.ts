import mongoose from "mongoose";

import type { FixtureDetails } from "@/lib/fixtures/changes";

import { connectToDatabase } from "./connection";
import {
  AvailabilityResponseModel,
  type AvailabilityStatus,
} from "./models/availability-response";

// Create or replace one player's response for a fixture; the compound index guarantees one row.
export async function upsertAvailability(input: {
  playerId: string;
  fixtureId: string;
  status: AvailabilityStatus;
  note?: string | null;
  seenFixtureDetails?: FixtureDetails;
}) {
  await connectToDatabase();
  return AvailabilityResponseModel.findOneAndUpdate(
    { playerId: input.playerId, fixtureId: input.fixtureId },
    { $set: {
      status: input.status,
      note: input.note ?? null,
      ...(input.seenFixtureDetails ? { seenFixtureDetails: input.seenFixtureDetails } : {}),
    } },
    { returnDocument: "after", upsert: true, setDefaultsOnInsert: true, runValidators: true }
  ).lean();
}

export async function markAvailabilityFixtureSeen(playerId: string, fixtureId: string, seenFixtureDetails: FixtureDetails) {
  await connectToDatabase();
  await AvailabilityResponseModel.updateOne(
    { playerId, fixtureId },
    { $set: { seenFixtureDetails } },
    { runValidators: true, timestamps: false },
  );
}

// Fetch responses for every fixture in a matchweek in one query.
export async function listResponsesForFixtures(fixtureIds: string[]) {
  await connectToDatabase();
  const validIds = fixtureIds.filter((fixtureId) =>
    mongoose.isValidObjectId(fixtureId)
  );
  if (validIds.length === 0) {
    return [];
  }
  return AvailabilityResponseModel.find({ fixtureId: { $in: validIds } })
    .sort({ updatedAt: 1 })
    .lean();
}
// Fetch a player's submitted responses for their availability history.
export async function listPlayerResponses(playerId: string, fixtureIds?: string[]) {
  if (!mongoose.isValidObjectId(playerId)) {
    return [];
  }
  const validIds = fixtureIds?.filter((id) => mongoose.isValidObjectId(id));
  if (validIds?.length === 0) {
    return [];
  }
  await connectToDatabase();
  return AvailabilityResponseModel.find(validIds
    ? { playerId, fixtureId: { $in: validIds } }
    : { playerId }).lean();
}
