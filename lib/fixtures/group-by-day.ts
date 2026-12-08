import { formatLondonDateInput } from "./datetime";

export type FixtureDay<T> = {
  /** UK calendar date shared by every fixture in the group (YYYY-MM-DD). */
  key: string;
  date: Date;
  fixtures: T[];
};

// Group fixtures by their UK calendar day, keeping the incoming order.
export function groupFixturesByDay<T extends { date: Date }>(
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

  return [...days.values()];
}
