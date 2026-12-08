import { formatLondonDateInput, londonWallTimeToUtc } from "@/lib/fixtures/datetime";

export function isWeekDate(value: unknown): value is string {
  return typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    londonWallTimeToUtc(value, "12:00") !== null;
}

export function matchesHref(week?: Date | string) {
  if (week instanceof Date) {
    week = formatLondonDateInput(week);
  }
  return isWeekDate(week) ? `/matches?week=${week}` : "/matches";
}
