import { Types } from "mongoose";
import { renderToReadableStream } from "react-dom/server";
import { expect, it, vi } from "vitest";

import MatchesPage from "@/app/matches/page";
import { listFixtures } from "@/lib/db";

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/auth", () => ({
  getCurrentUser: async () => ({ role: "admin", playerId: null, squad: null }),
}));
vi.mock("@/app/availability/actions", () => ({ saveAvailabilityAnswer: vi.fn() }));
vi.mock("@/lib/db", () => ({
  listFixtures: vi.fn(),
  listPlayerResponses: async () => [],
  listRankings: async () => [],
  listResponsesForFixtures: async () => [],
}));

it("labels an older matchweek as past without calling it the last played", async () => {
  const older = new Date("2026-11-04T13:00:00Z");
  const latest = new Date("2026-11-11T13:00:00Z");
  const fixture = {
    _id: new Types.ObjectId(),
    __v: 0,
    opponent: "Preview Opponent",
    venue: "Preview venue",
    date: older,
    availabilityDeadline: new Date("2026-11-03T20:00:00Z"),
    status: "closed",
    teamNumber: 1,
    gender: "male",
    homeOrAway: "home",
    createdAt: older,
    updatedAt: older,
  } as const;
  vi.mocked(listFixtures).mockResolvedValue([
    fixture,
    { ...fixture, _id: new Types.ObjectId(), date: latest },
  ]);

  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(new Date("2026-11-12T12:00:00Z"));
    const stream = await renderToReadableStream(
      <MatchesPage params={Promise.resolve({})} searchParams={Promise.resolve({ week: "2026-11-04" })} />
    );
    await stream.allReady;
    const html = await new Response(stream).text();

    expect(html).toContain(">Past matchweek</span>");
    expect(html).not.toContain(">Last played</span>");
    expect(html).toContain('href="/matches?week=2026-11-11"');
    expect(html).toContain('<time dateTime="2026-11-04">');
    expect(html).toMatch(/aria-label="Current matchweek"[^>]*href="\/matches"/);
  } finally {
    vi.useRealTimers();
  }
});
