import mongoose, { type QueryFilter } from "mongoose";

import { fixtureDetails } from "@/lib/fixtures/changes";

import { connectToDatabase } from "./connection";
import {
  FixtureModel,
  type Fixture,
  type FixtureStatus,
  type TeamGender,
  type HomeOrAway,
} from "./models/fixture";

export type FixtureScope = "upcoming" | "past" | "all";

export type FixtureListOptions = {
  /** Admins can see drafts; everyone else gets the published schedule. */
  includeDrafts?: boolean;
  gender?: TeamGender;
  now?: Date;
};

export type FixtureInput = {
  opponent: string;
  date: Date;
  venue: string;
  homeOrAway: HomeOrAway;
  gender: TeamGender;
  teamNumber: number;
  availabilityDeadline: Date;
  status: FixtureStatus;
};

export async function listFixtures(
  scope: FixtureScope = "all",
  options: FixtureListOptions = {}
) {
  await connectToDatabase();
  const now = options.now ?? new Date();
  const filter: QueryFilter<Fixture> = {};

  if (!options.includeDrafts) {
    filter.status = { $ne: "draft" };
  }
  if (options.gender) {
    filter.gender = options.gender;
  }

  if (scope === "upcoming") {
    return FixtureModel.find({ ...filter, date: { $gte: now } })
      .sort({ date: 1 })
      .lean();
  }
  if (scope === "past") {
    return FixtureModel.find({ ...filter, date: { $lt: now } })
      .sort({ date: -1 })
      .lean();
  }
  return FixtureModel.find(filter).sort({ date: 1 }).lean();
}

// Invalid ObjectIds are treated as not-found rather than thrown as cast errors.
export async function getFixtureById(id: string) {
  await connectToDatabase();
  if (!mongoose.isValidObjectId(id)) {
    return null;
  }
  return FixtureModel.findById(id).lean();
}

// Create and return a plain object so callers do not depend on a live Mongoose document.
export async function createFixture(input: FixtureInput) {
  await connectToDatabase();
  const fixture = await FixtureModel.create(input);
  return fixture.toObject();
}

export class FixtureEditConflictError extends Error {
  constructor() {
    super("This fixture changed after you opened it. Reload the page before saving again.");
    this.name = "FixtureEditConflictError";
  }
}

// Validate partial updates through the schema and return null for invalid or missing ids.
export async function updateFixture(id: string, input: Partial<FixtureInput>, expectedRevision: number) {
  await connectToDatabase();
  if (!mongoose.isValidObjectId(id)) {
    return null;
  }
  const fixture = await FixtureModel.findById(id).lean();
  if (!fixture) return null;
  if ((fixture.__v ?? 0) !== expectedRevision) throw new FixtureEditConflictError();

  const previous = fixtureDetails(fixture);
  const detailChange = (input.opponent !== undefined && input.opponent.trim() !== previous.opponent) ||
    (input.date !== undefined && input.date.getTime() !== previous.date.getTime()) ||
    (input.venue !== undefined && input.venue.trim() !== previous.venue);
  const captureOriginal = detailChange && !fixture.originalDetails;
  const updated = await FixtureModel.findOneAndUpdate(
    { _id: id, __v: fixture.__v ?? { $exists: false } },
    {
      $set: captureOriginal ? { ...input, originalDetails: previous } : input,
      $inc: { __v: 1 },
    },
    { returnDocument: "after", runValidators: true }
  ).lean();
  if (!updated) throw new FixtureEditConflictError();
  return updated;
}
