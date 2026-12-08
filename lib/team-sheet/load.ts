import { loadFixtureSelectionData, loadMemberMatchweek } from "@/lib/matchweeks/load";
import type { MatchweekViewer } from "@/lib/matchweeks/query";
import {
  buildMatchweekSelection,
  isMatchweekPast,
  type FixtureWithId,
  type Matchweek,
} from "@/lib/selection/matchweek";

type SelectionData = Awaited<ReturnType<typeof loadFixtureSelectionData>>;

export async function loadMatchweekSheet(
  matchweek: Matchweek<FixtureWithId>,
  now: Date,
  data?: SelectionData
) {
  const source = data ?? await loadFixtureSelectionData(matchweek.fixtures);
  const players = source.rankingsFor(matchweek.gender);
  const responses = matchweek.fixtures.flatMap((fixture) =>
    source.responsesFor(String(fixture._id))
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
  viewer: MatchweekViewer,
  requestedWeek?: unknown,
  now = new Date()
) {
  const day = await loadMemberMatchweek(viewer, requestedWeek, now);
  if (!day) {
    return null;
  }
  const data = await loadFixtureSelectionData(day.groups.flatMap((group) => group.fixtures));
  const groups = [day.primaryGroup, ...day.groups.filter((group) => group !== day.primaryGroup)];
  const sheets = await Promise.all(groups.map((group) => loadMatchweekSheet(group, now, data)));
  const primary = sheets[0];
  // Keep the legacy display preference when both groups are upcoming or both are played.
  const preferred = sheets.find((sheet) => sheet.lastPlayed === primary.lastPlayed && sheet.hasResponses) ?? primary;
  return [preferred, ...sheets.filter((sheet) => sheet !== preferred)];
}
