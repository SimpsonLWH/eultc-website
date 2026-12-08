import { renderToReadableStream } from "react-dom/server";
import { expect, it, vi } from "vitest";

import RankingsPage from "@/app/rankings/page";
import { getCurrentUser } from "@/lib/auth";
import { listRankingAccounts } from "@/lib/db";

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/db", () => ({ listRankingAccounts: vi.fn().mockResolvedValue([]) }));
vi.mock("@/app/rankings/actions", () => ({
  addPlayerAction: vi.fn(),
  movePlayerAction: vi.fn(),
  reassignPlayerSquadAction: vi.fn(),
  setPlayerActiveAction: vi.fn(),
}));

it("lets a captain manage a squad without a roster player record", async () => {
  vi.mocked(getCurrentUser).mockResolvedValue({
    id: "captain",
    name: "Captain",
    email: "captain@example.com",
    role: "admin",
    playerId: null,
    squad: null,
  });
  const stream = await renderToReadableStream(
    <RankingsPage params={Promise.resolve({})} searchParams={Promise.resolve({ squad: "female" })} />
  );
  await stream.allReady;
  const html = await new Response(stream).text();

  expect(html).toContain("Captain view");
  expect(html).toContain("Add a player");
  expect(listRankingAccounts).toHaveBeenCalledExactlyOnceWith("female");
});

it("does not let a member select another squad's rankings", async () => {
  vi.mocked(listRankingAccounts).mockClear();
  vi.mocked(getCurrentUser).mockResolvedValue({
    id: "member",
    name: "Member",
    email: "member@example.com",
    role: "player",
    playerId: "player",
    squad: "male",
  });
  const stream = await renderToReadableStream(
    <RankingsPage params={Promise.resolve({})} searchParams={Promise.resolve({ squad: "female" })} />
  );
  await stream.allReady;
  const html = await new Response(stream).text();

  expect(listRankingAccounts).toHaveBeenCalledExactlyOnceWith("male");
  expect(html).not.toContain("Ranking squads");
});
