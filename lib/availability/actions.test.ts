import { beforeEach, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";

import { markFixtureChangesSeen, saveAvailabilityAnswer } from "@/app/availability/actions";
import { getActivePlayerById, getFixtureById, markAvailabilityFixtureSeen, upsertAvailability } from "@/lib/db";
import { fixtureDetailsKey, unseenFixtureChanges } from "@/lib/fixtures/changes";

vi.mock("@/lib/auth", () => ({
  requireUser: async () => ({ role: "player", playerId: "player", squad: "female" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db", () => ({
  getActivePlayerById: vi.fn(),
  getFixtureById: vi.fn(),
  markAvailabilityFixtureSeen: vi.fn(),
  upsertAvailability: vi.fn(),
}));

beforeEach(() => vi.clearAllMocks());

const details = { opponent: "Glasgow", date: new Date("2026-07-11T12:00:00Z"), venue: "Meadows" };

it.each(["male", "female"] as const)("checks a %s fixture against the current stored player squad", async (gender) => {
  vi.mocked(getFixtureById).mockResolvedValue({
    ...details,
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
  form.set("status", "available");

  const result = await saveAvailabilityAnswer("fixture", details, null, form);
  if (gender === "female") {
    expect(result?.error).toMatch(/fixture or player/);
    expect(upsertAvailability).not.toHaveBeenCalled();
  } else {
    expect(result?.status).toBe("available");
    expect(revalidatePath).toHaveBeenCalledWith("/matches");
    expect(upsertAvailability).toHaveBeenCalledExactlyOnceWith({
      playerId: "player", fixtureId: "fixture", status: "available", note: null,
      seenFixtureDetails: details,
    });
  }
});

it("accepts an answer from a stale page without marking the newer fixture details seen", async () => {
  vi.mocked(getFixtureById).mockResolvedValue({
    ...details, gender: "female", status: "open", teamNumber: 1,
    availabilityDeadline: new Date(Date.now() + 60_000),
  } as NonNullable<Awaited<ReturnType<typeof getFixtureById>>>);
  vi.mocked(getActivePlayerById).mockResolvedValue({
    rankingPosition: 1, squad: "female",
  } as NonNullable<Awaited<ReturnType<typeof getActivePlayerById>>>);
  const form = new FormData();
  form.set("status", "available");
  const displayedDetails = { ...details, venue: "Old venue" };

  expect((await saveAvailabilityAnswer("fixture", displayedDetails, null, form))?.status).toBe("available");
  expect(upsertAvailability).toHaveBeenCalledWith({
    playerId: "player", fixtureId: "fixture", status: "available", note: null, seenFixtureDetails: displayedDetails,
  });
});

it("alerts a first-time responder when a fixture reverts to its original details before submission", async () => {
  const originalFixture = {
    ...details, originalDetails: details, gender: "female", status: "open", teamNumber: 1,
    availabilityDeadline: new Date(Date.now() + 60_000),
  } as NonNullable<Awaited<ReturnType<typeof getFixtureById>>>;
  const displayedDetails = { ...details, venue: "New venue" };
  vi.mocked(getFixtureById).mockResolvedValue(originalFixture);
  vi.mocked(getActivePlayerById).mockResolvedValue({
    rankingPosition: 1, squad: "female",
  } as NonNullable<Awaited<ReturnType<typeof getActivePlayerById>>>);
  const form = new FormData();
  form.set("status", "available");

  expect((await saveAvailabilityAnswer("fixture", displayedDetails, null, form))?.status).toBe("available");
  expect(upsertAvailability).toHaveBeenCalledOnce();
  const [savedAnswer] = vi.mocked(upsertAvailability).mock.calls[0];
  expect(unseenFixtureChanges(originalFixture, savedAnswer)).toEqual(["venue New venue → Meadows"]);
});

it("marks only the details actually shown, without changing the saved response or requiring an open signup", async () => {
  vi.mocked(getFixtureById).mockResolvedValue({
    ...details, gender: "female", status: "closed",
  } as NonNullable<Awaited<ReturnType<typeof getFixtureById>>>);

  await markFixtureChangesSeen("fixture", fixtureDetailsKey({ ...details, venue: "Old venue" }));
  expect(markAvailabilityFixtureSeen).not.toHaveBeenCalled();
  await markFixtureChangesSeen("fixture", fixtureDetailsKey(details));
  expect(markAvailabilityFixtureSeen).toHaveBeenCalledExactlyOnceWith("player", "fixture", details);
  expect(upsertAvailability).not.toHaveBeenCalled();
  expect(revalidatePath).toHaveBeenCalledWith("/");
  expect(revalidatePath).toHaveBeenCalledWith("/matches");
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
  form.set("status", "available");
  if (teamNumber) form.set("teamNumber", teamNumber);

  expect((await saveAvailabilityAnswer("fixture", details, null, form))?.error).toBeTruthy();
  expect(upsertAvailability).not.toHaveBeenCalled();
  expect(revalidatePath).not.toHaveBeenCalled();
});
