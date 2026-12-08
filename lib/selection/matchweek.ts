import { formatLondonDateInput } from "../fixtures/datetime";
import { eligibleTeams } from "../availability/eligibility";
import type { Fixture, FixtureStatus, TeamGender } from "../db/models/fixture";

export const SEEDS_PER_TEAM = 4;

export type SelectionPlayer = {
  id: string;
  name: string;
  rankingPosition: number;
  isActive: boolean;
};

type SelectionSlot = {
  seed: number;
  playerId: string | null;
};

export type SelectionTeam = {
  teamNumber: number;
  slots: SelectionSlot[];
};

/**
 * T08 - matchweek rules.
 *
 * A matchweek is every published fixture sharing a London kick-off date and
 * gender. Selection runs across the group: the strongest-first T07 engine
 * fills N teams of four, one team per fixture, ordered by teamNumber.
 */

/** The minimal fixture shape needed to group and select a matchweek. */
export type MatchweekFixture = {
  date: Date;
  gender: TeamGender;
  teamNumber: number;
  status: FixtureStatus;
};

export type Matchweek<T extends MatchweekFixture = MatchweekFixture> = {
  /** Stable grouping key: London kick-off date plus gender. */
  key: string;
  gender: TeamGender;
  /** Earliest kick-off on the group's shared London date. */
  date: Date;
  /** Fixtures ordered by teamNumber ascending, so team 1 is fixtures[0]. */
  fixtures: T[];
};

export type MatchweekSelectionTeam = SelectionTeam & { fixtureId: string };

export type MatchweekSelection = {
  result: {
    teams: MatchweekSelectionTeam[];
    incomplete: boolean;
    unfilledSlots: number;
  };
  /** Four ordered reserve slots after the selected teams. */
  reserves: SelectionReserve[];
  /** Distinct players with any response across the matchweek's fixtures. */
  respondedPlayerCount: number;
  availablePlayerCount: number;
  unavailablePlayerCount: number;
};

export type MatchweekResponse = {
  playerId: string;
  status: "available" | "unavailable";
  fixtureId: string;
};

export type SelectionReserve = {
  position: number;
  playerId: string | null;
};

/** A persisted fixture document: schema fields plus its stored id. */
export type FixtureWithId = Fixture & { _id: unknown };

/** Grouping key uses the London wall-clock date, not the UTC date. */
export function matchweekKey(date: Date, gender: TeamGender): string {
  return `${formatLondonDateInput(date)}|${gender}`;
}

export function isMatchweekFixture({ status }: Pick<MatchweekFixture, "status">): boolean {
  return status !== "draft" && status !== "cancelled";
}

/**
 * Group fixtures into matchweeks, excluding drafts and cancelled fixtures.
 * Teams within a group are ordered by teamNumber; groups by kick-off date.
 */
export function groupFixturesIntoMatchweeks<T extends MatchweekFixture>(
  fixtures: T[]
): Matchweek<T>[] {
  const groups = new Map<string, Matchweek<T>>();
  for (const fixture of fixtures) {
    if (!isMatchweekFixture(fixture)) {
      continue;
    }
    const key = matchweekKey(fixture.date, fixture.gender);
    const existing = groups.get(key);
    if (existing) {
      existing.fixtures.push(fixture);
      if (fixture.date.getTime() < existing.date.getTime()) {
        existing.date = fixture.date;
      }
    } else {
      groups.set(key, {
        key,
        gender: fixture.gender,
        date: fixture.date,
        fixtures: [fixture],
      });
    }
  }

  for (const group of groups.values()) {
    group.fixtures.sort((a, b) => a.teamNumber - b.teamNumber);
  }

  return [...groups.values()].sort(
    (a, b) =>
      a.date.getTime() - b.date.getTime() || a.gender.localeCompare(b.gender)
  );
}

function compareByRank(a: SelectionPlayer, b: SelectionPlayer): number {
  if (a.rankingPosition !== b.rankingPosition) {
    return a.rankingPosition - b.rankingPosition;
  }
  return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}

function emptyReserveSlots(): SelectionReserve[] {
  return Array.from({ length: 4 }, (_, index) => ({
    position: index + 1,
    playerId: null,
  }));
}

/**
 * Build the T07 selection for one matchweek.
 *
 * Availability is scoped to the fixture it answers. A player is considered
 * only for fixtures their rank allows, can be selected once, and unavailable
 * responses never remove an available answer for the same fixture.
 */
export function buildMatchweekSelection<
  T extends MatchweekFixture & { _id: unknown },
>(input: {
  matchweek: Matchweek<T>;
  players: SelectionPlayer[];
  responses: MatchweekResponse[];
}): MatchweekSelection {
  const fixturesById = new Map(
    input.matchweek.fixtures.map((fixture) => [String(fixture._id), fixture])
  );
  const playersById = new Map(
    input.players
      .filter((player) => player.isActive)
      .map((player) => [player.id, player])
  );
  const sortedPlayers = [...playersById.values()].sort(compareByRank);
  const statusByFixture = new Map<
    string,
    Map<string, MatchweekResponse["status"]>
  >();
  const respondedPlayerIds = new Set<string>();
  const availablePlayerIds = new Set<string>();

  for (const response of input.responses) {
    const fixture = fixturesById.get(response.fixtureId);
    const player = playersById.get(response.playerId);
    if (
      !fixture ||
      !player ||
      !eligibleTeams(player.rankingPosition).includes(fixture.teamNumber)
    ) {
      continue;
    }

    const fixtureResponses =
      statusByFixture.get(response.fixtureId) ??
      new Map<string, MatchweekResponse["status"]>();
    const existing = fixtureResponses.get(response.playerId);
    if (!existing || response.status === "available") {
      fixtureResponses.set(response.playerId, response.status);
    }
    statusByFixture.set(response.fixtureId, fixtureResponses);
    respondedPlayerIds.add(response.playerId);
    if (response.status === "available") {
      availablePlayerIds.add(response.playerId);
    }
  }

  const selectedPlayerIds = new Set<string>();
  const teams: MatchweekSelectionTeam[] = input.matchweek.fixtures.map(
    (fixture) => {
      const fixtureId = String(fixture._id);
      const availableForFixture = statusByFixture.get(fixtureId);
      const eligible = sortedPlayers
        .filter(
          (player) =>
            !selectedPlayerIds.has(player.id) &&
            availableForFixture?.get(player.id) === "available"
        )
        .slice(0, SEEDS_PER_TEAM);
      const slots: SelectionSlot[] = Array.from(
        { length: SEEDS_PER_TEAM },
        (_, seedIndex) => {
          const player = eligible[seedIndex];
          if (player) {
            selectedPlayerIds.add(player.id);
          }
          return {
            seed: seedIndex + 1,
            playerId: player?.id ?? null,
          };
        }
      );
      return { fixtureId, teamNumber: fixture.teamNumber, slots };
    }
  );

  const selectedCount = selectedPlayerIds.size;
  const unfilledSlots = input.matchweek.fixtures.length * SEEDS_PER_TEAM - selectedCount;
  const result: MatchweekSelection["result"] = {
    teams,
    incomplete: unfilledSlots > 0,
    unfilledSlots,
  };

  const reserves = emptyReserveSlots();
  const remainingAvailable = sortedPlayers
    .filter(
      (player) =>
        availablePlayerIds.has(player.id) && !selectedPlayerIds.has(player.id)
    )
    .slice(0, reserves.length);
  for (const [index, player] of remainingAvailable.entries()) {
    reserves[index] = { position: index + 1, playerId: player.id };
  }

  return {
    result,
    reserves,
    respondedPlayerCount: respondedPlayerIds.size,
    availablePlayerCount: availablePlayerIds.size,
    unavailablePlayerCount: respondedPlayerIds.size - availablePlayerIds.size,
  };
}

export function isMatchweekPast(matchweek: Matchweek, now: Date): boolean {
  return matchweek.fixtures.every((fixture) => fixture.date.getTime() < now.getTime());
}

/**
 * The matchweek containing the next upcoming fixture, falling back to
 * the most recent past one, or null when no published fixture exists.
 */
export function resolveDisplayMatchweek<T extends MatchweekFixture>(
  matchweeks: Matchweek<T>[],
  now = new Date()
): Matchweek<T> | null {
  const nowMillis = now.getTime();
  let nextMatchweek: Matchweek<T> | null = null;
  let nextKickoff = Infinity;
  let lastMatchweek: Matchweek<T> | null = null;
  let lastKickoff = -Infinity;

  for (const group of matchweeks) {
    for (const fixture of group.fixtures) {
      const kickoff = fixture.date.getTime();
      if (kickoff >= nowMillis) {
        if (kickoff < nextKickoff) {
          nextMatchweek = group;
          nextKickoff = kickoff;
        }
      } else if (kickoff >= lastKickoff) {
        lastMatchweek = group;
        lastKickoff = kickoff;
      }
    }
  }

  return nextMatchweek ?? lastMatchweek;
}
