import { renderToReadableStream } from "react-dom/server";
import { expect, it, vi } from "vitest";

import { listRankings } from "@/lib/db";
import Dashboard from "./dashboard";

vi.mock("@/lib/db", () => ({
  listPlayerResponses: async () => [],
  listRankings: vi.fn(),
}));
vi.mock("@/lib/matchweeks/load", () => ({
  loadMemberFixtures: async () => [],
}));

it("looks up a ranked women's player in her own squad on Home", async () => {
  vi.mocked(listRankings).mockImplementation(async (squad) => squad === "female"
    ? [{ id: "1", name: "Morgan Ellis", squad, email: "morgan@example.test", rankingPosition: 1, isActive: true, isAdmin: false }]
    : []);

  const stream = await renderToReadableStream(await Dashboard({
    user: { id: "user", playerId: "1", name: "Morgan Ellis", email: "morgan@example.test", role: "player", squad: "female" },
  }));
  await stream.allReady;
  const html = await new Response(stream).text();

  expect(listRankings).toHaveBeenCalledExactlyOnceWith("female");
  expect(html).not.toContain("Not ranked");
  expect(html).toContain("Top of the list");
});
