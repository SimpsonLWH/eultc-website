import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";

import { GET } from "@/app/api/rankings/route";
import { getCurrentUser, type CurrentUser } from "@/lib/auth";
import { listRankings } from "@/lib/db/players";

vi.mock("next/server", async (importOriginal) => ({
  ...await importOriginal<typeof import("next/server")>(),
  connection: vi.fn(),
}));
vi.mock("@/lib/db/players", () => ({ listRankings: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: vi.fn() }));

const captain: CurrentUser = {
  id: "captain", name: "Captain", email: "captain@example.test",
  role: "admin", squad: null, playerId: null,
};
const member: CurrentUser = {
  id: "member", name: "Member", email: "member@example.test",
  role: "player", squad: "female", playerId: "player-1",
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getCurrentUser).mockResolvedValue(captain);
});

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

it("does not expose ranked players to a signed-out request", async () => {
  vi.mocked(getCurrentUser).mockResolvedValue(null);
  vi.mocked(listRankings).mockResolvedValue([]);

  const response = await GET(new NextRequest("http://localhost/api/rankings"));

  expect(response.status).toBe(401);
  expect(listRankings).not.toHaveBeenCalled();
});

it("does not query the other squad for a signed-in member", async () => {
  vi.mocked(getCurrentUser).mockResolvedValue(member);
  vi.mocked(listRankings).mockResolvedValue([]);

  const response = await GET(new NextRequest("http://localhost/api/rankings?squad=male"));

  expect(response.status).toBe(403);
  expect(listRankings).not.toHaveBeenCalled();
});

it("allows a linked member to read their own squad", async () => {
  vi.mocked(getCurrentUser).mockResolvedValue(member);
  vi.mocked(listRankings).mockResolvedValue([]);

  const response = await GET(new NextRequest("http://localhost/api/rankings?squad=female"));

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ players: [] });
});
