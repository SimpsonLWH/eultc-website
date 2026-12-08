import { describe, expect, it } from "vitest";

import { canViewFixture, resolveMatchweekDay, summarizeNextMatchweek } from "./query";
import type { MatchweekFixture } from "@/lib/selection/matchweek";

function fixture(date: string, overrides: Partial<MatchweekFixture> = {}) {
  return {
    date: new Date(date),
    gender: "male" as const,
    status: "open" as const,
    teamNumber: 1,
    opponent: "Opposing club",
    venue: "College courts",
    homeOrAway: "home" as const,
    internal: "not public",
    ...overrides,
  };
}

const now = new Date("2026-07-10T12:00:00Z");
const fixtures = [
  fixture("2026-07-03T14:00:00Z"),
  fixture("2026-07-10T10:00:00Z"),
  fixture("2026-07-10T13:00:00Z", { gender: "female" }),
  fixture("2026-07-10T14:00:00Z", { status: "draft" }),
  fixture("2026-07-10T15:00:00Z", { status: "cancelled" }),
  fixture("2026-07-16T23:30:00Z"),
];
const member = { role: "player", squad: "male" } as const;
const captain = { role: "admin", squad: null } as const;

describe("matchweek queries", () => {
  it("limits players to their own non-draft fixtures while captains retain both squads", () => {
    expect(fixtures.filter((fixture) => canViewFixture(member, fixture))).toEqual(
      [fixtures[0], fixtures[1], fixtures[4], fixtures[5]]
    );
    expect(fixtures.filter((fixture) => canViewFixture(captain, fixture))).toEqual(fixtures);
    expect(fixtures.some((fixture) => canViewFixture({ ...member, squad: null }, fixture))).toBe(false);
  });

  it("uses the next kickoff, groups on London dates, and navigates distinct dates", () => {
    expect(resolveMatchweekDay(fixtures, undefined, now)).toMatchObject({
      week: "2026-07-10",
      previousWeek: "2026-07-03",
      nextWeek: "2026-07-17",
      groups: [{ gender: "male", fixtures: [fixtures[1]] }, { gender: "female", fixtures: [fixtures[2]] }],
    });
    expect(resolveMatchweekDay(fixtures, undefined, new Date("2026-08-01"))?.week).toBe("2026-07-17");
  });

  it("rejects invalid or inaccessible requested weeks and only navigates the supplied squad’s dates", () => {
    const visible = [...fixtures, fixture("2026-07-12T13:00:00Z", { gender: "female" })]
      .filter((fixture) => canViewFixture(member, fixture));
    for (const week of ["2026-02-30", "2026-7-10", "2026-07-12", " 2026-07-10", ["2026-07-10"]]) {
      expect(resolveMatchweekDay(visible, week, now)).toBeNull();
    }
    expect(resolveMatchweekDay(visible, "2026-07-10", now)).toMatchObject({
      nextWeek: "2026-07-17",
      groups: [{ gender: "male" }],
    });
  });

  it("returns only allowed public fields across both squads, excluding drafts and cancellations", () => {
    const summary = summarizeNextMatchweek(fixtures, now);
    expect(summary).toEqual({
      week: "2026-07-10",
      fixtures: [fixtures[1], fixtures[2]].map(({ date, gender, teamNumber, opponent, venue, homeOrAway }) => ({
        date, gender, teamNumber, opponent, venue, homeOrAway,
      })),
    });
    expect(summarizeNextMatchweek(fixtures, new Date("2026-08-01"))).toBeNull();
  });
});
