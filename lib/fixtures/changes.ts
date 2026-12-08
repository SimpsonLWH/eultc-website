import type { Fixture } from "@/lib/db/models/fixture";
import type { AvailabilityResponse } from "@/lib/db/models/availability-response";
import { formatLondonDateInput, formatLondonDateTime, formatLondonTime } from "./datetime";

export type FixtureDetails = Pick<Fixture, "opponent" | "date" | "venue">;

export function fixtureDetails({ opponent, date, venue }: FixtureDetails): FixtureDetails {
  return { opponent, date, venue };
}

export function fixtureDetailsKey({ opponent, date, venue }: FixtureDetails) {
  return JSON.stringify([opponent, date.toISOString(), venue]);
}

export function unseenFixtureChanges(
  fixture: Fixture,
  response: Pick<AvailabilityResponse, "seenFixtureDetails"> | undefined,
): string[] {
  if (!response || fixture.status === "draft" || fixture.status === "cancelled") return [];
  const seen = response.seenFixtureDetails ?? fixture.originalDetails;
  if (!seen) return [];

  const sameDay = formatLondonDateInput(seen.date) === formatLondonDateInput(fixture.date);
  const formatKickoff = sameDay ? formatLondonTime : formatLondonDateTime;
  return [
    ...(seen.opponent !== fixture.opponent ? [`opponent ${seen.opponent} → ${fixture.opponent}`] : []),
    ...(seen.date.getTime() !== fixture.date.getTime() ? [`kickoff ${formatKickoff(seen.date)} → ${formatKickoff(fixture.date)}`] : []),
    ...(seen.venue !== fixture.venue ? [`venue ${seen.venue} → ${fixture.venue}`] : []),
  ];
}
