import { eligibleTeams } from "@/lib/availability/eligibility";
import { isSignupOpen } from "@/lib/dashboard/next-fixture";
import type { FixtureWithId } from "@/lib/selection/matchweek";

export function resolveMemberAvailability<
  T extends Pick<FixtureWithId, "_id" | "teamNumber" | "status" | "availabilityDeadline">,
  Response,
>(fixtures: T[], rank: number, responses: ReadonlyMap<string, Response>, now: Date) {
  const teams = eligibleTeams(rank);
  const entries = fixtures
    .filter((fixture) => fixture.status !== "draft" && fixture.status !== "cancelled" && teams.includes(fixture.teamNumber))
    .map((fixture) => ({
      fixture,
      open: isSignupOpen(fixture, now),
      response: responses.get(String(fixture._id)) ?? null,
    }));
  const missing = entries.filter(({ response }) => response === null);
  const state = entries.length === 0 ? "ineligible"
    : missing.length === 0 ? "complete"
    : missing.some(({ open }) => !open) ? "closed"
    : "pending";
  return { state, entries };
}
