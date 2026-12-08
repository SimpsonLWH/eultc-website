import mongoose, { type QueryFilter } from "mongoose";

import { formatLondonDateInput, londonWallTimeToUtc } from "@/lib/fixtures/datetime";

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

export async function listPublicNextMatchdayFixtures(now: Date) {
  await connectToDatabase();
  const status = { $nin: ["draft", "cancelled"] } as const;
  const next = await FixtureModel.findOne({ status, date: { $gte: now } })
    .sort({ date: 1 })
    .select({ _id: 0, date: 1 })
    .lean<Pick<Fixture, "date">>();
  if (!next) return [];

  const day = formatLondonDateInput(next.date);
  const following = new Date(`${day}T00:00:00Z`);
  following.setUTCDate(following.getUTCDate() + 1);
  const start = londonWallTimeToUtc(day, "00:00");
  const end = londonWallTimeToUtc(following.toISOString().slice(0, 10), "00:00");
  if (!start || !end) return [];

  return FixtureModel.find({ status, date: { $gte: start, $lt: end } })
    .sort({ date: 1 })
    .select({ _id: 0, date: 1, status: 1, gender: 1, teamNumber: 1, opponent: 1, venue: 1, homeOrAway: 1 })
    .lean<Pick<Fixture, "date" | "status" | "gender" | "teamNumber" | "opponent" | "venue" | "homeOrAway">[]>();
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

// Validate partial updates through the schema and return null for invalid or missing ids.
export async function updateFixture(id: string, input: Partial<FixtureInput>) {
  await connectToDatabase();
  if (!mongoose.isValidObjectId(id)) {
    return null;
  }
  return FixtureModel.findByIdAndUpdate(
    id,
    { $set: input },
    { new: true, runValidators: true }
  ).lean();
}
