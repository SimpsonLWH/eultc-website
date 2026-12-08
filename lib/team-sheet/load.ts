import { listFixtures, listResponsesForFixtures } from "@/lib/db";
import { formatLondonDateInput } from "@/lib/fixtures/datetime";
import {
  groupFixturesIntoMatchweeks,
  isMatchweekPast,
  resolveDisplayMatchweek,
  type FixtureWithId,
  type Matchweek,
} from "@/lib/selection/matchweek";

export type DisplayMatchweek = {
  matchweek: Matchweek<FixtureWithId>;
  lastPlayed: boolean;
};

/**
 * The matchweek the live sheet shows: the next upcoming one, falling back to
 * the most recent past one. When several matchweeks share the resolved date
 * (for example men's and women's fixtures the same day), prefer the group
 * that has responses so a live week surfaces first.
 */
export async function loadDisplayMatchweek(): Promise<DisplayMatchweek | null> {
  const fixtures = await listFixtures("all");
  const now = new Date();
  const matchweeks = groupFixturesIntoMatchweeks(fixtures);
  const resolved = resolveDisplayMatchweek(matchweeks, now);
  if (!resolved) {
    return null;
  }

  const date = formatLondonDateInput(resolved.date);
  const lastPlayed = isMatchweekPast(resolved, now);
  const sameDate = matchweeks.filter(
    (group) =>
      formatLondonDateInput(group.date) === date &&
      isMatchweekPast(group, now) === lastPlayed
  );
  const preferred =
    sameDate.length > 1 ? ((await firstWithResponses(sameDate)) ?? resolved) : resolved;

  return {
    matchweek: preferred,
    lastPlayed,
  };
}

async function firstWithResponses(
  groups: Matchweek<FixtureWithId>[]
): Promise<Matchweek<FixtureWithId> | null> {
  for (const group of groups) {
    const responses = await listResponsesForFixtures(
      group.fixtures.map((fixture) => String(fixture._id))
    );
    if (responses.length > 0) {
      return group;
    }
  }
  return null;
}
