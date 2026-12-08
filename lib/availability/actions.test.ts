import { beforeEach, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";

import { saveAvailabilityAnswer } from "@/app/availability/actions";
import { getActivePlayerById, getFixtureById, upsertAvailability } from "@/lib/db";

vi.mock("@/lib/auth", () => ({
  requireUser: async () => ({ role: "player", playerId: "player", squad: "female" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db", () => ({
  getActivePlayerById: vi.fn(),
  getFixtureById: vi.fn(),
  upsertAvailability: vi.fn(),
}));

beforeEach(() => vi.clearAllMocks());

it.each(["male", "female"] as const)("checks a %s fixture against the current stored player squad", async (gender) => {
  vi.mocked(getFixtureById).mockResolvedValue({
    gender,
    status: "open",
    teamNumber: 1,
    availabilityDeadline: new Date(Date.now() + 60_000),
  } as NonNullable<Awaited<ReturnType<typeof getFixtureById>>>);
  vi.mocked(getActivePlayerById).mockResolvedValue({
    rankingPosition: 1,
    squad: "male",
  } as NonNullable<Awaited<ReturnType<typeof getActivePlayerById>>>);
  const form = new FormData();
  form.set("fixtureId", "fixture");
  form.set("status", "available");

  const result = await saveAvailabilityAnswer(null, form);
  if (gender === "female") {
    expect(result?.error).toMatch(/fixture or player/);
    expect(upsertAvailability).not.toHaveBeenCalled();
  } else {
    expect(result?.status).toBe("available");
    expect(revalidatePath).toHaveBeenCalledWith("/matches");
    expect(upsertAvailability).toHaveBeenCalledExactlyOnceWith({
      playerId: "player", fixtureId: "fixture", status: "available", note: null,
    });
  }
});

it.each([
  ["open", -1, undefined],
  ["cancelled", 60_000, undefined],
  ["open", 60_000, "2"],
] as const)("rejects a stale or forged answer (%s, %s, %s)", async (status, deadlineOffset, teamNumber) => {
  vi.mocked(getFixtureById).mockResolvedValue({
    gender: "male", status, teamNumber: 1,
    availabilityDeadline: new Date(Date.now() + deadlineOffset),
  } as NonNullable<Awaited<ReturnType<typeof getFixtureById>>>);
  vi.mocked(getActivePlayerById).mockResolvedValue({
    rankingPosition: 1, squad: "male",
  } as NonNullable<Awaited<ReturnType<typeof getActivePlayerById>>>);
  const form = new FormData();
  form.set("fixtureId", "fixture");
  form.set("status", "available");
  if (teamNumber) form.set("teamNumber", teamNumber);

  expect((await saveAvailabilityAnswer(null, form))?.error).toBeTruthy();
  expect(upsertAvailability).not.toHaveBeenCalled();
  expect(revalidatePath).not.toHaveBeenCalled();
});
