import type { TeamGender } from "@/lib/db/models/fixture";

import { formatLondonDateInput } from "./datetime";

export type FixtureDay<T> = {
  /** UK calendar date shared by every fixture in the group (YYYY-MM-DD). */
  key: string;
  date: Date;
  fixtures: T[];
};

type DayFixture = { date: Date; gender: TeamGender; teamNumber: number };

// Within a day: kick-off first, then M1, M2, ... before W1, W2, ...
function compareWithinDay(a: DayFixture, b: DayFixture): number {
  return (
    a.date.getTime() - b.date.getTime() ||
    Number(a.gender === "female") - Number(b.gender === "female") ||
    a.teamNumber - b.teamNumber
  );
}

// Group fixtures by their UK calendar day, keeping the incoming day order.
export function groupFixturesByDay<T extends DayFixture>(
  fixtures: T[]
): FixtureDay<T>[] {
  const days = new Map<string, FixtureDay<T>>();

  for (const fixture of fixtures) {
    const key = formatLondonDateInput(fixture.date);
    const day = days.get(key);
    if (day) {
      day.fixtures.push(fixture);
    } else {
      days.set(key, { key, date: fixture.date, fixtures: [fixture] });
    }
  }

  return [...days.values()].map((day) => ({
    ...day,
    fixtures: day.fixtures.toSorted(compareWithinDay),
  }));
}
