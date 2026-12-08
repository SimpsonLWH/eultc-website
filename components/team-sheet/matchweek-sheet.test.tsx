import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  buildMatchweekSelection,
  groupFixturesIntoMatchweeks,
  type FixtureWithId,
} from "@/lib/selection/matchweek";

import MatchweekSheet, { type PlayerDirectory } from "./matchweek-sheet";

const DATE = new Date("2026-11-04T13:00:00.000Z");

const fixture: FixtureWithId = {
  _id: "fixture-1",
  opponent: "Preview Opponent",
  date: DATE,
  venue: "Preview venue",
  homeOrAway: "home",
  gender: "male",
  teamNumber: 1,
  availabilityDeadline: new Date("2026-11-03T20:00:00.000Z"),
  status: "open",
  createdAt: new Date("2026-10-01T12:00:00.000Z"),
  updatedAt: new Date("2026-10-01T12:00:00.000Z"),
};

const playersById: PlayerDirectory = new Map(
  Array.from({ length: 8 }, (_, index) => [
    `player-${index + 1}`,
    { name: `Player ${index + 1}`, rankingPosition: index + 1 },
  ])
);

describe("MatchweekSheet", () => {
  it("renders and highlights the correct fixture when team numbers repeat", () => {
    const second = { ...fixture, _id: "fixture-2", opponent: "Second Opponent" };
    const [matchweek] = groupFixturesIntoMatchweeks([fixture, second]);
    const selection = buildMatchweekSelection({
      matchweek,
      players: [...playersById].map(([id, player]) => ({
        ...player,
        id,
        isActive: true,
      })),
      responses: [
        { fixtureId: String(fixture._id), playerId: "player-1", status: "available" },
        { fixtureId: second._id, playerId: "player-2", status: "available" },
      ],
    });
    const html = renderToStaticMarkup(
      <MatchweekSheet
        currentPlayerId="player-1"
        focusFixtureId={String(fixture._id)}
        isAdmin={false}
        matchweek={matchweek}
        playersById={playersById}
        selection={selection}
      />
    );

    expect(html).toMatch(/ring-2 ring-club-600[^>]*>[\s\S]*?Preview Opponent[\s\S]*?Player 1/);
    expect(html).toMatch(/Second Opponent[\s\S]*?Player 2/);
    expect(html.match(/>M1 vs Second Opponent<\/h2>/g)).toHaveLength(1);
    expect(html).not.toContain("Wed 4 Nov");
    expect(html).toContain("M1 vs Preview Opponent");
    expect(html).toContain("M1 vs Second Opponent");
    expect(html).toContain("You: M1 · Seed 1");
  });

  it("shows both captain actions in an incomplete team summary", () => {
    const [matchweek] = groupFixturesIntoMatchweeks([fixture]);
    const selection = buildMatchweekSelection({
      matchweek,
      players: [{ id: "player-1", name: "Player 1", rankingPosition: 1, isActive: true }],
      responses: [{ fixtureId: String(fixture._id), playerId: "player-1", status: "available" }],
    });
    const html = renderToStaticMarkup(
      <MatchweekSheet
        currentPlayerId={null}
        isAdmin
        showSelectionAction
        matchweek={matchweek}
        playersById={playersById}
        selection={selection}
      />
    );

    expect(html).toMatch(/role="status"[^>]*>[^<]*M1: 3 unfilled[^<]*<\/p><div[^>]*><a[^>]*href="\/selection"[^>]*>Open response tracker<\/a><a[^>]*href="\/selection"[^>]*>Open Selection<\/a>/);
  });

  it("shows a responded-player summary and four reserve slots", () => {
    const html = renderToStaticMarkup(
      <MatchweekSheet
        currentPlayerId={null}
        isAdmin
        showSelectionAction
        matchweek={{
          key: "2026-11-04|male",
          gender: "male",
          date: DATE,
          fixtures: [fixture],
        }}
        playersById={playersById}
        selection={{
          result: {
            teams: [
              {
                fixtureId: String(fixture._id),
                teamNumber: 1,
                slots: [1, 2, 3, 4].map((seed) => ({
                  seed,
                  playerId: `player-${seed}`,
                })),
              },
            ],
            incomplete: false,
            unfilledSlots: 0,
          },
          reserves: [5, 6, 7, 8].map((rank) => ({
            position: rank - 4,
            playerId: `player-${rank}`,
          })),
          respondedPlayerCount: 8,
          availablePlayerCount: 8,
          unavailablePlayerCount: 0,
        }}
      />
    );

    expect(html).toContain("8 players responded");
    expect(html).toContain("8 available");
    expect(html).toContain('href="/selection"');
    expect(html).toContain("Open Selection");
    expect(html).toContain("Reserves");
    expect(html).toContain("Reserve 1");
    expect(html).toContain("Player 5");
    expect(html).toContain("Reserve 4");
    expect(html).toContain("Player 8");
  });
});
