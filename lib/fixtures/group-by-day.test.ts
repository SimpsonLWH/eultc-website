import { describe, expect, it } from "vitest";

import { groupFixturesByDay } from "./group-by-day";

describe("groupFixturesByDay", () => {
  it("groups same-day fixtures and keeps the incoming order", () => {
    const fixtures = [
      { id: "a", date: new Date("2026-12-13T14:00:00Z") },
      { id: "b", date: new Date("2026-12-13T16:00:00Z") },
      { id: "c", date: new Date("2026-12-20T13:00:00Z") },
    ];

    const days = groupFixturesByDay(fixtures);

    expect(days.map((day) => day.key)).toEqual(["2026-12-13", "2026-12-20"]);
    expect(days[0].fixtures.map((fixture) => fixture.id)).toEqual(["a", "b"]);
  });

  it("uses the UK calendar day rather than the UTC day", () => {
    // 23:30 UTC on 30 June is 00:30 BST on 1 July.
    const days = groupFixturesByDay([
      { date: new Date("2026-06-30T23:30:00Z") },
    ]);

    expect(days[0].key).toBe("2026-07-01");
  });
});
