import { Types } from "mongoose";
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import FixtureDetailPage from "@/app/fixtures/[fixtureId]/page";
import FixtureTeamSheetPage from "@/app/fixtures/[fixtureId]/team-sheet/page";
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

describe("cancelled fixture team sheet", () => {
  beforeEach(() => {
    vi.mocked(getFixtureById).mockResolvedValue(cancelledFixture);
    vi.mocked(listFixtures).mockResolvedValue([cancelledFixture, publishedFixture]);
  });

  it("omits the team sheet link from the cancelled fixture", async () => {
    const stream = await renderToReadableStream(
      <FixtureDetailPage
        params={Promise.resolve({ fixtureId })}
        searchParams={Promise.resolve({})}
      />
    );
    await stream.allReady;
    const html = await new Response(stream).text();
    expect(html).toContain("Cancelled Opponent");
    expect(html).not.toContain(`/fixtures/${fixtureId}/team-sheet`);
  });

  it("does not serve a published sibling's sheet at the cancelled fixture URL", async () => {
    const stream = await renderToReadableStream(
      <FixtureTeamSheetPage params={Promise.resolve({ fixtureId })} />
    );
    await stream.allReady;
    const html = await new Response(stream).text();
    expect(html).toContain("No published sheet for this fixture");
  });
});
