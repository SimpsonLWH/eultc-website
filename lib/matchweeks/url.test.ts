import { expect, it } from "vitest";

import { matchesHref } from "./url";

it("preserves a validated week and uses the London date for fixture links", () => {
  expect(matchesHref("2026-10-25")).toBe("/matches?week=2026-10-25");
  expect(matchesHref(new Date("2026-10-24T23:30:00Z"))).toBe("/matches?week=2026-10-25");
  expect(matchesHref("2026-02-30")).toBe("/matches");
});
