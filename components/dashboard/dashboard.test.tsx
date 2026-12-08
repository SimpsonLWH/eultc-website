import { renderToReadableStream } from "react-dom/server";
import { Types } from "mongoose";
import { beforeEach, expect, it, vi } from "vitest";

import type { CurrentUser } from "@/lib/auth";
import { listPlayerResponses, listRankings } from "@/lib/db";
import { loadMemberFixtures } from "@/lib/matchweeks/load";
import Dashboard from "./dashboard";

vi.mock("@/lib/db", () => ({
  listPlayerResponses: vi.fn(),
  listRankings: vi.fn(),
}));
vi.mock("@/app/availability/actions", () => ({
  markFixtureChangesSeen: vi.fn(),
}));
vi.mock("@/lib/matchweeks/load", () => ({
  loadMemberFixtures: vi.fn(),
}));

const playerId = new Types.ObjectId();
const user: CurrentUser = {
  id: "user", playerId: String(playerId), name: "Morgan Ellis",
  email: "morgan@example.test", role: "player", squad: "female",
};

async function renderDashboard(viewer = user) {
  const stream = await renderToReadableStream(await Dashboard({ user: viewer }));
  await stream.allReady;
  return new Response(stream).text();
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(loadMemberFixtures).mockResolvedValue([]);
  vi.mocked(listPlayerResponses).mockResolvedValue([]);
});

it("looks up a ranked women's player in her own squad on Home", async () => {
  vi.mocked(listRankings).mockImplementation(async (squad) => squad === "female"
    ? [{ id: String(playerId), name: "Morgan Ellis", squad, email: "morgan@example.test", rankingPosition: 1, isActive: true, isAdmin: false }]
    : []);

  const html = await renderDashboard();

  expect(listRankings).toHaveBeenCalledExactlyOnceWith("female");
  expect(html).not.toContain("Not ranked");
  expect(html).toContain("Women");
  expect(html).toContain("W1");
  expect(html).toContain("No upcoming fixtures");
  expect(html).toContain(">Open Matches</a>");
});

it("shows the actionable London date, own team first, and a status per eligible fixture", async () => {
  const now = new Date("2026-07-10T16:00:00Z");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  try {
    const fixture = {
      _id: new Types.ObjectId(), __v: 0, opponent: "Glasgow W3", venue: "Meadows",
      teamNumber: 3, gender: "female", homeOrAway: "home", status: "open",
      date: new Date("2026-07-10T23:30:00Z"), availabilityDeadline: new Date("2026-07-10T22:00:00Z"),
      createdAt: now, updatedAt: now,
    } as const;
    const answered = { ...fixture, _id: new Types.ObjectId(), teamNumber: 2, opponent: "Stirling W2", availabilityDeadline: now };
    const closed = { ...fixture, _id: new Types.ObjectId(), date: new Date("2026-07-10T23:00:00Z"), teamNumber: 1, status: "closed", opponent: "Heriot-Watt W1" } as const;
    vi.mocked(loadMemberFixtures).mockResolvedValue([
      { ...fixture, _id: new Types.ObjectId(), status: "draft", opponent: "Draft opponent" },
      { ...fixture, _id: new Types.ObjectId(), status: "cancelled", opponent: "Cancelled opponent" },
      { ...fixture, _id: new Types.ObjectId(), teamNumber: 4, opponent: "Ineligible opponent" },
      closed,
      { ...fixture, _id: new Types.ObjectId(), date: new Date("2026-07-11T23:30:00Z"), opponent: "Later opponent" },
      answered,
      fixture,
    ]);
    vi.mocked(listRankings).mockResolvedValue([{
      id: String(playerId), name: user.name, email: user.email, squad: "female",
      rankingPosition: 9, isActive: true, isAdmin: false,
    }]);
    vi.mocked(listPlayerResponses).mockResolvedValue([{
      _id: new Types.ObjectId(), __v: 0, playerId, fixtureId: answered._id,
      status: "available", note: "Private note", createdAt: now, updatedAt: now,
    }]);

    const html = await renderDashboard();
    expect(listPlayerResponses).toHaveBeenCalledExactlyOnceWith(String(playerId), [fixture, closed, answered].map(({ _id }) => String(_id)));
    expect(html.match(/href="\/matches\?week=2026-07-11"/g)).toHaveLength(1);
    expect(html).toContain(">Set availability</a>");
    expect(html).toContain(">Next matchday</h2>");
    expect(html).toContain('dateTime="2026-07-11"');
    expect(html.replaceAll("<!-- -->", "")).toContain(">1 to answer</strong>");
    expect(html).toMatch(/<time[^>]*>00:30<\/time>/);
    expect(html.indexOf("W3 vs Glasgow W3")).toBeLessThan(html.indexOf("W1 vs Heriot-Watt W1"));
    expect(html).toMatch(/W3 vs Glasgow W3[^]*?Not answered[^]*?W1 vs Heriot-Watt W1[^]*?Signup closed[^]*?W2 vs Stirling W2[^]*?Available/);
    for (const text of ["Draft opponent", "Cancelled opponent", "Ineligible opponent", "Later opponent", "Private note"]) {
      expect(html).not.toContain(text);
    }
  } finally {
    vi.useRealTimers();
  }
});

it("explains when the member is not ranked without showing a teammate's fixtures", async () => {
  vi.mocked(listRankings).mockResolvedValue([]);
  const html = await renderDashboard();
  expect(html).toContain("Not ranked");
  expect(html).toContain("once a captain adds you");
  expect(html.match(/href="\/matches"/g)).toHaveLength(1);
});

it("prompts for availability when only a fixture beyond the preview still needs an answer", async () => {
  const now = new Date("2026-07-10T12:00:00Z");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  try {
    const fixtures = Array.from({ length: 6 }, (_, i) => ({
      _id: new Types.ObjectId(), __v: 0, opponent: `Opponent ${i + 1}`, venue: "Meadows",
      teamNumber: 1, gender: "female", homeOrAway: "home", status: "open",
      date: new Date(Date.UTC(2026, 6, 11, 12, i)), availabilityDeadline: new Date("2026-07-11T11:00:00Z"),
      createdAt: now, updatedAt: now,
    } as const));
    vi.mocked(loadMemberFixtures).mockResolvedValue(fixtures);
    vi.mocked(listRankings).mockResolvedValue([{
      id: String(playerId), name: user.name, email: user.email, squad: "female",
      rankingPosition: 1, isActive: true, isAdmin: false,
    }]);
    vi.mocked(listPlayerResponses).mockResolvedValue(fixtures.slice(0, 5).map(({ _id }) => ({
      _id: new Types.ObjectId(), __v: 0, playerId, fixtureId: _id,
      status: "available", note: null, createdAt: now, updatedAt: now,
    })));

    const html = (await renderDashboard()).replaceAll("<!-- -->", "");
    expect(html).toContain("W1 vs Opponent 5");
    expect(html).not.toContain("W1 vs Opponent 6");
    expect(listPlayerResponses).toHaveBeenCalledExactlyOnceWith(String(playerId), fixtures.map(({ _id }) => String(_id)));
    expect(html).toContain(">Set availability</a>");
    expect(html).toContain(">1 to answer</strong>");
  } finally {
    vi.useRealTimers();
  }
});

it("alerts a player who already answered after a fixture moves without replacing their answer", async () => {
  const now = new Date("2026-07-10T12:00:00Z");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  try {
    const fixture = {
      _id: new Types.ObjectId(), __v: 0, opponent: "Glasgow W1", venue: "Meadows",
      teamNumber: 1, gender: "female", homeOrAway: "home", status: "open",
      date: new Date("2026-07-11T13:00:00Z"), availabilityDeadline: new Date("2026-07-11T11:00:00Z"),
      createdAt: now, updatedAt: now,
      originalDetails: { opponent: "Glasgow W1", venue: "Meadows", date: new Date("2026-07-11T12:00:00Z") },
    } as const;
    vi.mocked(loadMemberFixtures).mockResolvedValue([fixture, { ...fixture, _id: new Types.ObjectId(), opponent: "Unanswered fixture" }]);
    vi.mocked(listRankings).mockResolvedValue([{
      id: String(playerId), name: user.name, email: user.email, squad: "female",
      rankingPosition: 1, isActive: true, isAdmin: false,
    }]);
    vi.mocked(listPlayerResponses).mockResolvedValue([{
      _id: new Types.ObjectId(), __v: 0, playerId, fixtureId: fixture._id,
      status: "available", note: null, createdAt: now, updatedAt: now,
    }]);

    const html = (await renderDashboard()).replaceAll("<!-- -->", "");
    expect(html).toContain("Changed: kickoff 13:00 → 14:00");
    expect(html.match(/Changed:/g)).toHaveLength(1);
    expect(html).toContain(">Available</span>");
    expect(html).toContain(">Mark seen</button>");
  } finally {
    vi.useRealTimers();
  }
});

it("shows squad but no team or rank for a captain without a player record", async () => {
  const html = await renderDashboard({ ...user, role: "admin", squad: null, playerId: null });
  expect(html).toContain("Both squads");
  expect(html).not.toContain(">Team</dt>");
  expect(html).not.toContain(">Rank</dt>");
});
