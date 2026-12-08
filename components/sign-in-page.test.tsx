import { renderToReadableStream } from "react-dom/server";
import { expect, it, vi } from "vitest";

import SignInPage from "@/app/sign-in/page";

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: async () => null }));
vi.mock("@/lib/auth/dev-login", () => ({ isDevLoginEnabled: () => true }));
vi.mock("@/lib/db/players", () => ({
  listRankings: async () => [{ email: "player@example.test", name: "Player" }],
}));
vi.mock("@/lib/db/roles", () => ({ listAdmins: async () => [] }));
vi.mock("@/app/sign-in/actions", () => ({ quickSignIn: vi.fn(), signInWithPassword: vi.fn() }));

it("puts password sign-in before the development shortcuts and does not force focus", async () => {
  const stream = await renderToReadableStream(<SignInPage />);
  await stream.allReady;
  const html = await new Response(stream).text();

  expect(html).toMatch(/name="email"[^]*name="password"[^]*<details[^>]*><summary[^>]*>Development sign-in/);
  expect(html).toContain("Continue as ");
  expect(html).not.toMatch(/<details[^>]* open/);
  expect(html).not.toMatch(/autofocus/i);
});
