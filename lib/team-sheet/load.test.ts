import { Types } from "mongoose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { listFixtures, listRankings, listResponsesForFixtures } from "@/lib/db";
import { loadDisplayMatchweek } from "./load";

vi.mock("@/lib/db", () => ({
  listFixtures: vi.fn(),
  listPlayerResponses: async () => [],
  listRankings: vi.fn(),
  listResponsesForFixtures: vi.fn(),
}));

const early = new Date("2026-10-24T23:30:00.000Z");
const late = new Date("2026-10-25T15:00:00.000Z");
const fixture = {
  _id: new Types.ObjectId(),
  __v: 0,
  createdAt: early,
  updatedAt: early,
  date: early,
  availabilityDeadline: new Date("2026-10-23T18:00:00.000Z"),
  gender: "male",
  homeOrAway: "home",
  opponent: "Preview Opponent",
  status: "open",
  teamNumber: 1,
  venue: "Preview venue",
} as const;
const lateFixture = {
  ...fixture,
  _id: new Types.ObjectId(),
  date: late,
  gender: "female",
} as const;
const lateResponse = {
  _id: new Types.ObjectId(),
  __v: 0,
  fixtureId: lateFixture._id,
  playerId: new Types.ObjectId(),
  status: "available",
  note: null,
  createdAt: early,
  updatedAt: early,
} as const;
const captain = { role: "admin", squad: null, playerId: null } as const;
const malePlayerId = new Types.ObjectId();

describe("loadDisplayMatchweek", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-24T22:00:00.000Z"));
    vi.mocked(listFixtures).mockResolvedValue([fixture, lateFixture]);
    vi.mocked(listRankings).mockImplementation(async (squad = "male") => [{
      id: String(squad === "female" ? lateResponse.playerId : malePlayerId),
      name: "Preview Player",
      email: "preview@example.test",
      rankingPosition: 1,
      isAdmin: false,
      isActive: true,
      squad,
    }]);
    vi.mocked(listResponsesForFixtures).mockImplementation(async (ids) =>
      ids.includes(String(lateFixture._id)) ? [lateResponse] : []
    );
  });

  afterEach(() => vi.useRealTimers());

  it("prefers the group with responses on the same London date even across UTC midnight", async () => {
    const { display } = await loadDisplayMatchweek(captain);

    expect(display?.sheets[0].matchweek.key).toBe("2026-10-25|female");
    expect(display?.sheets[1].matchweek.key).toBe("2026-10-25|male");
  });

  it("does not label a matchweek as played before its last kickoff", async () => {
    vi.setSystemTime(new Date("2026-10-25T13:00:00.000Z"));
    vi.mocked(listFixtures).mockResolvedValue([
      fixture,
      { ...lateFixture, gender: "male", teamNumber: 2 },
    ]);

    expect((await loadDisplayMatchweek(captain)).display?.sheets[0].lastPlayed).toBe(false);
  });

  it.each([
    { scenario: "neither group has responses", withResponses: false },
    { scenario: "both groups have responses", withResponses: true },
  ])("uses the next actual kickoff when $scenario", async ({ withResponses }) => {
    vi.setSystemTime(new Date("2026-10-25T14:00:00.000Z"));
    const eveningFixture = {
      ...fixture,
      _id: new Types.ObjectId(),
      date: new Date("2026-10-25T18:00:00.000Z"),
      teamNumber: 2,
    };
    const responses = withResponses
      ? [
          lateResponse,
          { ...lateResponse, _id: new Types.ObjectId(), fixtureId: eveningFixture._id, playerId: malePlayerId },
        ]
      : [];
    vi.mocked(listResponsesForFixtures).mockImplementation(async (ids) =>
      responses.filter((response) => ids.includes(String(response.fixtureId)))
    );
    vi.mocked(listFixtures).mockResolvedValue([
      { ...fixture, date: new Date("2026-10-25T13:00:00.000Z") },
      lateFixture,
      eveningFixture,
    ]);

    expect((await loadDisplayMatchweek(captain)).display?.sheets[0].matchweek.key).toBe("2026-10-25|female");
  });

  it("returns only the viewer's group and ignores historical cross-squad responses", async () => {
    vi.mocked(listResponsesForFixtures).mockResolvedValue([
      { ...lateResponse, fixtureId: fixture._id },
    ]);

    const { display: week } = await loadDisplayMatchweek({ role: "player", squad: "male", playerId: String(malePlayerId) });

    expect(week?.availability?.entries.map(({ fixture }) => fixture.gender)).toEqual(["male"]);
    expect(week?.availability?.entries[0].response).toBeNull();
    expect(week?.sheets).toEqual([]);
    expect(listResponsesForFixtures).toHaveBeenLastCalledWith([String(fixture._id)]);
    const { display: adminWeek } = await loadDisplayMatchweek(captain);
    expect(adminWeek?.sheets.find(({ matchweek }) => matchweek.gender === "male")?.selection.respondedPlayerCount).toBe(0);
  });
});
