import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";

import { GET } from "@/app/api/rankings/route";
import { listRankings } from "@/lib/db/players";

vi.mock("next/server", async (importOriginal) => ({
  ...await importOriginal<typeof import("next/server")>(),
  connection: vi.fn(),
}));
vi.mock("@/lib/db/players", () => ({ listRankings: vi.fn() }));

beforeEach(() => vi.resetAllMocks());

it.each(["", "?squad=male", "?squad=female"])(
  "keeps the rankings response shape for %s",
  async (query) => {
    const squad = query === "?squad=female" ? "female" : "male";
    vi.mocked(listRankings).mockResolvedValue([
      { id: "1", name: "Player", rankingPosition: 1, squad, email: "player@example.com", isActive: true, isAdmin: false },
    ]);

    const response = await GET(new NextRequest(`http://localhost/api/rankings${query}`));
    expect(listRankings).toHaveBeenCalledExactlyOnceWith(squad);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      players: [{ id: "1", name: "Player", rankingPosition: 1 }],
    });
  }
);

it("rejects an invalid squad without querying the roster", async () => {
  const response = await GET(new NextRequest("http://localhost/api/rankings?squad=mixed"));
  expect(response.status).toBe(400);
  expect(listRankings).not.toHaveBeenCalled();
});
