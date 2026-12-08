import type { CurrentUser } from "@/lib/auth/user-projection";
import { formatLondonDateInput, londonWallTimeToUtc } from "@/lib/fixtures/datetime";
import {
  groupFixturesIntoMatchweeks,
  resolveDisplayMatchweek,
  type MatchweekFixture,
} from "@/lib/selection/matchweek";

export type MatchweekViewer = Pick<CurrentUser, "role" | "squad">;

export function canViewFixture(
  viewer: MatchweekViewer,
  fixture: Pick<MatchweekFixture, "gender" | "status">
) {
  return viewer.role === "admin" ||
    (viewer.squad === fixture.gender && fixture.status !== "draft");
}

export function resolveMatchweekDay<T extends MatchweekFixture>(
  fixtures: T[],
  requestedWeek: unknown,
  now: Date
) {
  if (requestedWeek !== undefined && (
    typeof requestedWeek !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(requestedWeek) ||
    !londonWallTimeToUtc(requestedWeek, "12:00")
  )) {
    return null;
  }

  const groups = groupFixturesIntoMatchweeks(fixtures);
  const weekFor = (group: (typeof groups)[number]) => formatLondonDateInput(group.date);
  const weeks = [...new Set(groups.map(weekFor))];
  const eligibleGroups = typeof requestedWeek === "string"
    ? groups.filter((group) => weekFor(group) === requestedWeek)
    : groups;
  const primaryGroup = resolveDisplayMatchweek(eligibleGroups, now);
  if (!primaryGroup) {
    return null;
  }

  const week = weekFor(primaryGroup);
  const index = weeks.indexOf(week);
  return {
    week,
    primaryGroup,
    groups: eligibleGroups.filter((group) => weekFor(group) === week),
    previousWeek: weeks[index - 1] ?? null,
    nextWeek: weeks[index + 1] ?? null,
  };
}

type PublicFixture = MatchweekFixture & {
  opponent: string;
  venue: string;
  homeOrAway: "home" | "away";
};

export function summarizeNextMatchweek(fixtures: PublicFixture[], now: Date) {
  const day = resolveMatchweekDay(fixtures, undefined, now);
  if (!day || !day.groups.some((group) => group.fixtures.some((fixture) => fixture.date >= now))) {
    return null;
  }

  return {
    week: day.week,
    fixtures: day.groups
      .flatMap((group) => group.fixtures)
      .sort((a, b) => a.date.getTime() - b.date.getTime())
      .map(({ date, gender, teamNumber, opponent, venue, homeOrAway }) => ({
        date, gender, teamNumber, opponent, venue, homeOrAway,
      })),
  };
}
