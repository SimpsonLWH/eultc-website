import { describe, expect, it } from "vitest";

import { groupFixturesByDay } from "./group-by-day";

const at = (iso: string) => new Date(iso);

describe("groupFixturesByDay", () => {
  it("groups same-day fixtures and keeps the incoming day order", () => {
    const fixtures = [
      { id: "b", date: at("2026-12-20T13:00:00Z"), gender: "male" as const, teamNumber: 1 },
      { id: "a", date: at("2026-12-13T14:00:00Z"), gender: "male" as const, teamNumber: 1 },
    ];

    const days = groupFixturesByDay(fixtures);

    expect(days.map((day) => day.key)).toEqual(["2026-12-20", "2026-12-13"]);
  });

  it("orders a day by kick-off, then men's teams before women's, then team number", () => {
    const days = groupFixturesByDay([
      { id: "W1", date: at("2026-12-13T14:00:00Z"), gender: "female" as const, teamNumber: 1 },
      { id: "late", date: at("2026-12-13T16:00:00Z"), gender: "male" as const, teamNumber: 1 },
      { id: "M2", date: at("2026-12-13T14:00:00Z"), gender: "male" as const, teamNumber: 2 },
      { id: "M1", date: at("2026-12-13T14:00:00Z"), gender: "male" as const, teamNumber: 1 },
    ]);

    expect(days[0].fixtures.map((fixture) => fixture.id)).toEqual([
      "M1",
      "M2",
      "W1",
      "late",
    ]);
  });

  it("uses the UK calendar day rather than the UTC day", () => {
    // 23:30 UTC on 30 June is 00:30 BST on 1 July.
    const days = groupFixturesByDay([
      { date: at("2026-06-30T23:30:00Z"), gender: "male" as const, teamNumber: 1 },
    ]);

    expect(days[0].key).toBe("2026-07-01");
  });
});
