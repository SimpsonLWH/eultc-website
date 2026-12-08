import { Types } from "mongoose";
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import MatchesPage from "@/app/matches/page";
import SelectionPage from "@/app/selection/page";
import { listFixtures, listPlayerResponses, listRankings, listResponsesForFixtures } from "@/lib/db";

const fixtureId = new Types.ObjectId();

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/auth", () => {
  const user = { role: "player", playerId: "player-1", squad: "male" };
  const admin = { role: "admin", playerId: null, squad: null };
  return {
    getCurrentUser: vi.fn().mockResolvedValue(user),
    requireAdmin: async () => admin,
  };
});
vi.mock("@/app/availability/actions", () => ({
  markFixtureChangesSeen: vi.fn(),
  saveAvailabilityAnswer: vi.fn(),
}));
vi.mock("@/lib/db", () => ({
  listFixtures: vi.fn(),
  listPlayerResponses: vi.fn(),
  listRankings: vi.fn(),
  listResponsesForFixtures: vi.fn(),
}));

describe("signup deadline", () => {
  beforeEach(() => {
    vi.mocked(listPlayerResponses).mockResolvedValue([]);
    vi.mocked(listRankings).mockResolvedValue([{ id: "player-1", name: "Player One", email: "player@example.test", rankingPosition: 5, isActive: true, isAdmin: false, squad: "male" }]);
    vi.mocked(listResponsesForFixtures).mockResolvedValue([]);
    const hour = 60 * 60 * 1000;
    const now = Date.now();
    vi.mocked(listFixtures).mockResolvedValue([
      {
        _id: fixtureId,
        __v: 0,
        opponent: "Preview Opponent",
        venue: "Preview venue",
        date: new Date(now + hour),
        availabilityDeadline: new Date(now - hour),
        status: "open",
        teamNumber: 1,
        gender: "male",
        homeOrAway: "home",
        createdAt: new Date(now - 8 * 24 * hour),
        updatedAt: new Date(now - 8 * 24 * hour),
      },
    ]);
  });

  it("keeps a fixture in the captain’s tracker after the deadline", async () => {
    const { getCurrentUser } = await import("@/lib/auth");
    vi.mocked(getCurrentUser).mockResolvedValueOnce({ id: "captain", role: "admin", playerId: null, squad: null, name: "Captain", email: "captain@example.test" });
    const [fixture] = await listFixtures();
    vi.mocked(listFixtures).mockResolvedValue([
      fixture,
      { ...fixture, _id: new Types.ObjectId(), teamNumber: 2, availabilityDeadline: new Date(Date.now() + 30 * 60 * 1000) },
      { ...fixture, _id: new Types.ObjectId(), teamNumber: 3, status: "draft" },
      { ...fixture, _id: new Types.ObjectId(), teamNumber: 4, status: "cancelled" },
    ]);
    const stream = await renderToReadableStream(<SelectionPage />);
    await stream.allReady;
    const html = await new Response(stream).text();
    expect(html).toContain(`href="/selection/${fixtureId}"`);
    expect(html).toMatch(/M1 vs Preview Opponent<[^]*?>Closed<\/span>/);
    expect(html).toMatch(/M2 vs Preview Opponent<[^]*?>Open<\/span>/);
    expect(html).not.toMatch(/M[34] vs Preview Opponent/);
  });

  it("tells the player that an expired signup is closed", async () => {
    const stream = await renderToReadableStream(
      <MatchesPage params={Promise.resolve({})} searchParams={Promise.resolve({})} />
    );
    await stream.allReady;
    const html = await new Response(stream).text();
    expect(html).toContain("Signup has closed");
    expect(html).toContain("M1 vs Preview Opponent");
    expect(html).not.toContain("opening time has not been set");
    expect(html).not.toContain('name="status"');
    expect(html).not.toContain("Signup closes");
  });

  it("shows the open signup deadline once and puts one-tap answers before the collapsed note", async () => {
    const [fixture] = await listFixtures();
    const availabilityDeadline = new Date(Date.now() + 30 * 60 * 1000);
    vi.mocked(listFixtures).mockResolvedValue([{ ...fixture, availabilityDeadline }]);
    const stream = await renderToReadableStream(
      <MatchesPage params={Promise.resolve({})} searchParams={Promise.resolve({})} />
    );
    await stream.allReady;
    const html = (await new Response(stream).text()).replaceAll("<!-- -->", "");

    expect(html.match(/Signup closes/g)).toHaveLength(1);
    expect(html).toContain(`Signup closes <time dateTime="${availabilityDeadline.toISOString()}">`);
    expect(html).toMatch(/value="available"[^]*value="unavailable"[^]*<details><summary[^>]*>Add a note \(optional\)/);
  });

  it("shows a changed closed fixture even when browsing a different matchweek", async () => {
    const [fixture] = await listFixtures();
    vi.mocked(listFixtures).mockResolvedValue([{
      ...fixture, status: "closed",
      originalDetails: { opponent: "Old opponent", venue: "Old venue", date: fixture.date },
    }]);
    vi.mocked(listPlayerResponses).mockResolvedValue([{
      _id: new Types.ObjectId(), __v: 0, playerId: new Types.ObjectId(), fixtureId,
      status: "available", note: null, createdAt: fixture.createdAt, updatedAt: fixture.createdAt,
    }]);
    const stream = await renderToReadableStream(
      <MatchesPage params={Promise.resolve({})} searchParams={Promise.resolve({ week: "2000-01-01" })} />
    );
    await stream.allReady;
    const html = (await new Response(stream).text()).replaceAll("<!-- -->", "");
    expect(html).toContain("Changed: opponent Old opponent → Preview Opponent · venue Old venue → Preview venue");
    expect(html).toContain("Mark seen");
    expect(html).toContain("You said available");
  });

  it.each(["cancelled", "closed"] as const)("keeps a saved note visible for an excluded %s fixture", async (status) => {
    const [fixture] = await listFixtures();
    vi.mocked(listFixtures).mockResolvedValue([{ ...fixture, status, teamNumber: 5 }]);
    vi.mocked(listPlayerResponses).mockResolvedValue([{
      _id: new Types.ObjectId(),
      __v: 0,
      playerId: new Types.ObjectId(),
      fixtureId,
      status: "unavailable",
      note: "My saved response note",
      createdAt: fixture.createdAt,
      updatedAt: fixture.updatedAt,
    }]);

    const stream = await renderToReadableStream(
      <MatchesPage params={Promise.resolve({})} searchParams={Promise.resolve({})} />
    );
    await stream.allReady;
    const html = await new Response(stream).text();
    expect(html).toContain("Your locked responses");
    expect(html).toContain("My saved response note");
    expect(html).toContain("Signup locked");
    expect(html).not.toContain('name="status"');
  });
});
