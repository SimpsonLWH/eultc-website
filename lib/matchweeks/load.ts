import { getFixtureById, listFixtures, listPublicNextMatchdayFixtures, listRankings, listResponsesForFixtures } from "@/lib/db";
import type { FixtureScope } from "@/lib/db/fixtures";
import type { Squad } from "@/lib/rankings/squad";
import type { FixtureWithId } from "@/lib/selection/matchweek";

import { canViewFixture, resolveMatchweekDay, summarizeNextMatchweek, type MatchweekViewer } from "./query";

export async function loadMemberFixtures(
  viewer: MatchweekViewer,
  scope: FixtureScope = "all",
  now = new Date()
) {
  if (viewer.role !== "admin" && !viewer.squad) {
    return [];
  }
  const fixtures = await listFixtures(scope, {
    includeDrafts: viewer.role === "admin",
    gender: viewer.role === "admin" ? undefined : viewer.squad ?? undefined,
    now,
  });
  return fixtures.filter((fixture) => canViewFixture(viewer, fixture));
}

export async function loadMemberFixture(viewer: MatchweekViewer, fixtureId: string) {
  const fixture = await getFixtureById(fixtureId);
  return fixture && canViewFixture(viewer, fixture) ? fixture : null;
}

export async function loadMemberMatchweek(
  viewer: MatchweekViewer,
  requestedWeek?: unknown,
  now = new Date()
) {
  return resolveMatchweekDay(await loadMemberFixtures(viewer, "all", now), requestedWeek, now);
}

export async function loadPublicNextMatchweek(now = new Date()) {
  return summarizeNextMatchweek(await listPublicNextMatchdayFixtures(now), now);
}

export async function loadFixtureSelectionData(fixtures: Pick<FixtureWithId, "_id" | "gender">[]) {
  const idsBySquad = new Map(fixtures.map((fixture) => [String(fixture._id), fixture.gender]));
  const squads = new Set(idsBySquad.values());
  const [rankings, responses] = await Promise.all([
    Promise.all([...squads].map(async (squad) => [squad, await listRankings(squad)] as const)),
    idsBySquad.size ? listResponsesForFixtures([...idsBySquad.keys()]) : [],
  ]);
  const rankingsBySquad = new Map(rankings);
  const playerIds = new Map(rankings.map(([squad, players]) => [
    squad, new Set(players.map((player) => player.id)),
  ]));
  const responsesByFixture = new Map<string, typeof responses>();
  for (const response of responses) {
    const id = String(response.fixtureId);
    const squad = idsBySquad.get(id);
    if (squad && playerIds.get(squad)?.has(String(response.playerId))) {
      const answers = responsesByFixture.get(id) ?? [];
      answers.push(response);
      responsesByFixture.set(id, answers);
    }
  }

  return {
    rankingsFor: (squad: Squad) => rankingsBySquad.get(squad) ?? [],
    responsesFor: (fixtureId: string) => responsesByFixture.get(fixtureId) ?? [],
  };
}
