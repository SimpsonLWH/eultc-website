import { isSignupOpen } from "@/lib/dashboard/next-fixture";
import { listPlayerResponses } from "@/lib/db";
import { unseenFixtureChanges } from "@/lib/fixtures/changes";
import { loadFixtureSelectionData, loadMemberFixtures } from "@/lib/matchweeks/load";
import { resolveMemberAvailability } from "@/lib/matchweeks/member-availability";
import { resolveMatchweekDay, type MatchweekViewer } from "@/lib/matchweeks/query";
import {
  buildMatchweekSelection,
  isMatchweekPast,
  type FixtureWithId,
  type Matchweek,
} from "@/lib/selection/matchweek";

type SelectionData = Awaited<ReturnType<typeof loadFixtureSelectionData>>;

function loadMatchweekSheet(
  matchweek: Matchweek<FixtureWithId>,
  now: Date,
  data: SelectionData
) {
  const players = data.rankingsFor(matchweek.gender);
  const responses = matchweek.fixtures.flatMap((fixture) =>
    data.responsesFor(String(fixture._id))
  );

  return {
    matchweek,
    lastPlayed: isMatchweekPast(matchweek, now),
    selection: buildMatchweekSelection({
      matchweek,
      players,
      responses: responses.map((response) => ({
        playerId: String(response.playerId),
        fixtureId: String(response.fixtureId),
        status: response.status,
      })),
    }),
    playersById: new Map(players.map(({ id, name, rankingPosition }) => [
      id, { name, rankingPosition },
    ])),
    hasResponses: responses.length > 0,
  };
}

export async function loadDisplayMatchweek(
  viewer: MatchweekViewer & { playerId: string | null },
  requestedWeek?: unknown,
  now = new Date()
) {
  const [fixtures, saved] = await Promise.all([
    loadMemberFixtures(viewer, "all", now),
    viewer.role !== "admin" && viewer.playerId && viewer.squad ? listPlayerResponses(viewer.playerId) : [],
  ]);
  const day = resolveMatchweekDay(fixtures, requestedWeek, now);
  const display = day && await buildDisplayMatchweek(viewer, day, now);
  const visibleIds = new Set(display?.availability?.entries.map(({ fixture }) => String(fixture._id)));
  const savedByFixture = new Map(saved.map((response) => [String(response.fixtureId), response]));
  const changedFixtures = fixtures.flatMap((fixture) => {
    const id = String(fixture._id);
    const changes = unseenFixtureChanges(fixture, savedByFixture.get(id));
    return changes.length ? [{ fixture, changes }] : [];
  });
  const lockedResponses = fixtures.flatMap((fixture) => {
    const id = String(fixture._id);
    const response = savedByFixture.get(id);
    return response && !visibleIds.has(id) && !isSignupOpen(fixture, now)
      ? [{ fixture, response }] : [];
  });

  return { display, lockedResponses, changedFixtures };
}

async function buildDisplayMatchweek(
  viewer: MatchweekViewer & { playerId: string | null },
  day: NonNullable<ReturnType<typeof resolveMatchweekDay<FixtureWithId>>>,
  now: Date,
) {
  const fixtures = day.groups.flatMap((group) => group.fixtures);
  const data = await loadFixtureSelectionData(fixtures);
  const groups = [day.primaryGroup, ...day.groups.filter((group) => group !== day.primaryGroup)];
  const player = viewer.role !== "admin" && viewer.squad
    ? data.rankingsFor(viewer.squad).find(({ id }) => id === viewer.playerId)
    : undefined;
  const responses = new Map(fixtures.flatMap((fixture) => {
    const id = String(fixture._id);
    const response = data.responsesFor(id).find(({ playerId }) => String(playerId) === player?.id);
    return response ? [[id, response] as const] : [];
  }));
  const availability = viewer.role === "admin"
    ? null
    : resolveMemberAvailability(fixtures, player?.rankingPosition ?? 0, responses, now);
  const sheets = availability && availability.state !== "complete"
    ? []
    : groups.map((group) => loadMatchweekSheet(group, now, data));
  const primary = sheets[0];
  // Keep the legacy display preference when both groups are upcoming or both are played.
  const preferred = primary
    ? sheets.find((sheet) => sheet.lastPlayed === primary.lastPlayed && sheet.hasResponses) ?? primary
    : null;
  return {
    date: day.primaryGroup.date,
    previousWeek: day.previousWeek,
    nextWeek: day.nextWeek,
    availability,
    sheets: preferred ? [preferred, ...sheets.filter((sheet) => sheet !== preferred)] : [],
  };
}
