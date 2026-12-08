import { describe, expect, it } from "vitest";

import { resolveMemberAvailability } from "./member-availability";

const now = new Date("2026-12-13T12:00:00Z");
const first = { _id: "first", teamNumber: 1, status: "open", availabilityDeadline: new Date("2026-12-13T13:00:00Z") } as const;
const second = { ...first, _id: "second", teamNumber: 2 } as const;

describe("matchweek availability", () => {
  it("requires a distinct answer for every eligible fixture", () => {
    const fixtures = [first, second];
    expect(resolveMemberAvailability(fixtures, 5, new Map([["first", "unavailable"]]), now).state).toBe("pending");
    expect(resolveMemberAvailability(fixtures, 5, new Map([["first", "unavailable"], ["second", "available"]]), now).state).toBe("complete");
    expect(resolveMemberAvailability(fixtures, 1, new Map([["first", "available"]]), now).state).toBe("complete");
  });

  it("locks expired cards and never unlocks a sheet with missing answers", () => {
    const fixtures = [{ ...first, availabilityDeadline: now }, second];
    const result = resolveMemberAvailability(fixtures, 5, new Map([["second", "available"]]), now);
    expect(result.state).toBe("closed");
    expect(result.entries.map(({ open }) => open)).toEqual([false, true]);
  });

  it("does not offer controls for ineligible, draft, or cancelled fixtures", () => {
    const result = resolveMemberAvailability([
      second,
      { ...first, status: "draft" },
      { ...first, status: "cancelled" },
    ], 1, new Map(), now);
    expect(result).toEqual({ state: "ineligible", entries: [] });
  });
});
