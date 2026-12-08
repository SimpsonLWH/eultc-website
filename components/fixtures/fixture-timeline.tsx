import { londonCalendarDay } from "@/lib/fixtures/datetime";
import { groupFixturesByDay } from "@/lib/fixtures/group-by-day";

import FixtureCard, { type FixtureCardData } from "./fixture-card";

type FixtureTimelineProps = {
  fixtures: FixtureCardData[];
  showEditLink: boolean;
};

// The schedule as a day-by-day timeline: a date column, then that day's fixtures.
export default function FixtureTimeline({
  fixtures,
  showEditLink,
}: FixtureTimelineProps) {
  return (
    <ol className="space-y-8">
      {groupFixturesByDay(fixtures).map((day) => {
        const { weekday, day: dayOfMonth, month } = londonCalendarDay(day.date);

        return (
          <li
            key={day.key}
            className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[8.5rem_minmax(0,1fr)] sm:gap-6"
          >
            <h3 className="flex items-baseline gap-2 self-start sm:sticky sm:top-28 sm:block">
              <span className="block text-base font-semibold text-club-950">
                {dayOfMonth} {month}
              </span>
              <span className="block text-sm text-muted">{weekday}</span>
            </h3>
            <div className="relative border-l border-dashed border-control pl-4 sm:pl-6">
              <span
                aria-hidden="true"
                className="absolute top-2 -left-[5px] size-2.5 rounded-full bg-club-600 ring-4 ring-canvas"
              />
              <ul className="divide-y divide-line overflow-hidden rounded-surface squircle border border-line bg-surface">
                {day.fixtures.map((fixture) => (
                  <li key={fixture.id}>
                    <FixtureCard fixture={fixture} showEditLink={showEditLink} />
                  </li>
                ))}
              </ul>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
