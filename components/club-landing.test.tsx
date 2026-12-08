import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import Home from "@/app/page";
import PublicNav from "@/components/public-nav";
import { summarizeNextMatchweek } from "@/lib/matchweeks/query";

const { getCurrentUser, loadPublicNextMatchweek } = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  loadPublicNextMatchweek: vi.fn(),
}));

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getCurrentUser }));
vi.mock("@/lib/matchweeks/load", () => ({ loadPublicNextMatchweek }));
vi.mock("@/components/club-landing-motion", () => ({ default: () => null }));
vi.mock("@/components/dashboard/dashboard", () => ({
  default: () => <p>Member dashboard</p>,
}));

const fixture = {
  date: new Date("2026-12-09T14:00:00Z"),
  gender: "male",
  teamNumber: 1,
  opponent: "Heriot-Watt M1",
  venue: "Meadows Tennis Courts",
  homeOrAway: "home",
  status: "open",
  playerName: "Private Player Name",
  availabilityAnswer: "Private answer",
  responseCount: 127,
} as const;

async function renderHome() {
  const stream = await renderToReadableStream(<><PublicNav /><Home /></>);
  await stream.allReady;
  return new Response(stream).text();
}

describe("public next matchweek", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getCurrentUser.mockResolvedValue(null);
  });

  it("shows both squads, links to every fixture on overflow, and omits private fields", async () => {
    loadPublicNextMatchweek.mockResolvedValue(summarizeNextMatchweek([
      fixture,
      { ...fixture, gender: "female", teamNumber: 2, opponent: "St Andrews W2", homeOrAway: "away" },
      { ...fixture, teamNumber: 3, opponent: "Glasgow M3" },
      { ...fixture, status: "draft", opponent: "Draft opponent" },
      { ...fixture, status: "cancelled", opponent: "Cancelled opponent" },
    ], new Date("2026-12-08T12:00:00Z")));

    const html = await renderHome();
    expect(html).toContain('href="/#this-week"');
    expect(html).toContain('href="#this-week"');
    const [preview, schedule] = html.split('id="this-week"');
    expect(preview).toContain("M1 vs Heriot-Watt M1");
    expect(preview).toContain("W2 vs St Andrews W2");
    expect(preview).not.toContain("M3 vs Glasgow M3");
    expect(schedule).toMatch(/<ul[^>]*aria-label="Scheduled fixtures"[^]*<time[^>]*>14:00<\/time>[^]*<h3>M1 vs Heriot-Watt M1<\/h3>/);
    for (const text of ["M1 vs Heriot-Watt M1", "W2 vs St Andrews W2", "M3 vs Glasgow M3", "Wed 9 Dec", "14:00", "Meadows Tennis Courts", "Away", "Home"]) {
      expect(schedule).toContain(text);
    }
    for (const text of ["Draft opponent", "Cancelled opponent", "Private Player Name", "Private answer", "responseCount"]) {
      expect(html).not.toContain(text);
    }
  });

  it("targets the hero when every fixture fits in the preview", async () => {
    loadPublicNextMatchweek.mockResolvedValue(summarizeNextMatchweek([fixture], new Date("2026-12-08")));
    const html = await renderHome();
    expect(html.match(/id="this-week"/g)).toHaveLength(1);
    expect(html.split('id="this-week"')[1]).toContain("M1 vs Heriot-Watt M1");
    expect(html).not.toContain("View all 1");
  });

  it("puts the remaining kickoff first without reordering the full schedule", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-09T15:30:00Z"));
    try {
      loadPublicNextMatchweek.mockResolvedValue(summarizeNextMatchweek([
        fixture,
        { ...fixture, date: new Date("2026-12-09T15:00:00Z"), opponent: "Second kickoff" },
        { ...fixture, date: new Date("2026-12-09T16:00:00Z"), opponent: "Remaining kickoff" },
      ], new Date()));

      const [preview, schedule] = (await renderHome()).split('id="this-week"');
      expect(preview).toMatch(/Remaining kickoff[^]*Heriot-Watt M1/);
      expect(preview).not.toContain("Second kickoff");
      expect(schedule).toMatch(/Heriot-Watt M1[^]*Second kickoff[^]*Remaining kickoff/);
    } finally {
      vi.useRealTimers();
    }
  });

  it("distinguishes no fixtures from a database failure without losing the club page", async () => {
    loadPublicNextMatchweek.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("Private database error"));
    const empty = await renderHome();
    const failed = await renderHome();
    expect(empty).toContain("No upcoming BUCS fixtures.");
    expect(failed).toContain("Fixtures are temporarily unavailable.");
    expect(failed).not.toContain("Private database error");
    for (const html of [empty, failed]) {
      expect(html).toContain('id="this-week"');
      expect(html).toContain("Find your next session.");
    }
  });

  it("does not load the public fixtures for signed-in members", async () => {
    getCurrentUser.mockResolvedValue({ role: "player" });
    expect(await renderHome()).toContain("Member dashboard");
    expect(loadPublicNextMatchweek).not.toHaveBeenCalled();
  });
});
