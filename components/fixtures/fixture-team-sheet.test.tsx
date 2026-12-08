import { Types } from "mongoose";
import { renderToReadableStream } from "react-dom/server";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import FixtureDetailPage from "@/app/fixtures/[fixtureId]/page";
import FixtureTeamSheetPage from "@/app/fixtures/[fixtureId]/team-sheet/page";
import MatchesPage from "@/app/matches/page";
import { getFixtureById, listFixtures } from "@/lib/db";

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/auth", () => {
  const user = { role: "player", playerId: "player-1", squad: "male" };
  return {
    getCurrentUser: async () => user,
    requireUser: async () => user,
  };
});
vi.mock("@/lib/db", () => ({
  getFixtureById: vi.fn(),
  listFixtures: vi.fn(),
  listPlayerResponses: async () => [],
  listRankings: async () => [],
  listResponsesForFixtures: async () => [],
}));

const cancelledFixture = {
  _id: new Types.ObjectId(),
  __v: 0,
  opponent: "Cancelled Opponent",
  venue: "Preview venue",
  date: new Date("2026-11-04T13:00:00.000Z"),
  availabilityDeadline: new Date("2026-11-03T20:00:00.000Z"),
  createdAt: new Date("2026-10-01T12:00:00.000Z"),
  updatedAt: new Date("2026-10-01T12:00:00.000Z"),
  homeOrAway: "home",
  gender: "male",
  teamNumber: 1,
  status: "cancelled",
} as const;
const publishedFixture = {
  ...cancelledFixture,
  _id: new Types.ObjectId(),
  opponent: "Published Opponent",
  teamNumber: 2,
  status: "open",
} as const;
const fixtureId = String(cancelledFixture._id);

async function renderLegacyPage(page: ReactNode, digest: string) {
  const errors: unknown[] = [];
  const stream = await renderToReadableStream(page, { onError: (error) => { errors.push(error); } });
  await stream.allReady;
  expect(errors).toEqual([expect.objectContaining({ digest })]);
  return new Response(stream).text();
}

describe("cancelled fixture team sheet", () => {
  beforeEach(() => {
    vi.mocked(getFixtureById).mockResolvedValue(cancelledFixture);
    vi.mocked(listFixtures).mockResolvedValue([cancelledFixture, publishedFixture]);
  });

  it("redirects a cancelled fixture to its London week", async () => {
    const html = await renderLegacyPage(
      <FixtureDetailPage params={Promise.resolve({ fixtureId })} />,
      "NEXT_REDIRECT;replace;/matches?week=2026-11-04;307;"
    );
    expect(html).not.toContain(`/fixtures/${fixtureId}/team-sheet`);
  });

  it("does not redirect the cancelled fixture's team sheet to a sibling matchweek", async () => {
    await renderLegacyPage(
      <FixtureTeamSheetPage params={Promise.resolve({ fixtureId })} />,
      "NEXT_HTTP_ERROR_FALLBACK;404"
    );
  });

  it("redirects a published fixture's team sheet to the correct matchweek", async () => {
    vi.mocked(getFixtureById).mockResolvedValue(publishedFixture);
    await renderLegacyPage(
      <FixtureTeamSheetPage params={Promise.resolve({ fixtureId: String(publishedFixture._id) })} />,
      "NEXT_REDIRECT;replace;/matches?week=2026-11-04;307;"
    );
  });

  it("keeps cancelled fixtures off the matchweek", async () => {
    const week = await renderToReadableStream(
      <MatchesPage params={Promise.resolve({})} searchParams={Promise.resolve({ week: "2026-11-04" })} />
    );
    await week.allReady;
    expect(await new Response(week).text()).not.toContain("Cancelled Opponent");
  });
});
