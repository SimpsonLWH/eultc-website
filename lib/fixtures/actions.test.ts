import { describe, expect, it, vi } from "vitest";

import { createFixtureAction, updateFixtureAction } from "@/app/fixtures/actions";
import type { FixtureInput } from "@/lib/db/fixtures";

vi.mock("@/lib/auth", () => ({ requireAdmin: async () => {} }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => { throw new Error(`Redirect: ${path}`); },
}));
vi.mock("@/lib/db", () => ({
  createFixture: async (fixture: FixtureInput) => fixture,
  updateFixture: async (_id: string, fixture: FixtureInput) => fixture,
}));

describe("fixture save destinations", () => {
  it.each([
    ["cancelled", "/fixtures"],
    ["draft", "/fixtures"],
    ["open", "/matches?week=2026-07-10"],
    ["closed", "/matches?week=2026-07-10"],
  ])("returns to %s fixtures at %s after either save", async (status, path) => {
    const formData = new FormData();
    for (const [name, value] of Object.entries({
      opponent: "Heriot-Watt",
      venue: "Meadows",
      date: "2026-07-10",
      time: "00:30",
      deadlineDate: "2026-07-09",
      deadlineTime: "20:00",
      homeOrAway: "home",
      gender: "male",
      teamNumber: "1",
      status,
    })) formData.set(name, value);

    const saves = [createFixtureAction(null, formData), updateFixtureAction("fixture-1", 0, null, formData)];
    await Promise.all(saves.map((save) => expect(save).rejects.toThrow(`Redirect: ${path}`)));
  });
});
