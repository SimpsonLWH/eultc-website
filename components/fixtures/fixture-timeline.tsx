import Link from "next/link";

import { londonCalendarDay } from "@/lib/fixtures/datetime";
import { groupFixturesByDay } from "@/lib/fixtures/group-by-day";
import { matchesHref } from "@/lib/matchweeks/url";
import { SQUAD_LABELS, SQUADS } from "@/lib/rankings/squad";
import { isMatchweekFixture } from "@/lib/selection/matchweek";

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
            className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[8.5rem_minmax(0,1fr)] lg:gap-6"
          >
            <h3 className="flex items-baseline gap-2 self-start lg:sticky lg:top-28 lg:block">
              <span className="block text-base font-semibold text-club-950">
                {dayOfMonth} {month}
              </span>
              <span className="block text-sm text-muted">{weekday}</span>
            </h3>
            <div className="relative space-y-3 border-l border-dashed border-control pl-4 lg:pl-6">
              <span
                aria-hidden="true"
                className="absolute top-2 -left-[5px] size-2.5 rounded-full bg-club-600 ring-4 ring-canvas"
              />
              {SQUADS.map((squad) => {
                const fixtures = day.fixtures.filter((fixture) => fixture.gender === squad);
                if (fixtures.length === 0) return null;

                return (
                  <section
                    key={squad}
                    aria-label={`${SQUAD_LABELS[squad]} fixtures on ${dayOfMonth} ${month}`}
                    className="overflow-hidden rounded-surface squircle border border-line bg-surface"
                  >
                    <div className="flex items-center justify-between gap-3 border-b border-line bg-surface-muted py-1 pl-4 pr-2 sm:pl-5 sm:pr-3">
                      <h4 className="text-sm font-semibold text-club-950">
                        {SQUAD_LABELS[squad]}
                      </h4>
                      {fixtures.some(isMatchweekFixture) && (
                        <Link
                          className="inline-flex min-h-9 items-center rounded-control px-2 text-sm font-semibold text-club-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-club-600"
                          href={matchesHref(day.key)}
                        >
                          View Matches<span className="sr-only"> for {SQUAD_LABELS[squad]} on {dayOfMonth} {month}</span>
                        </Link>
                      )}
                    </div>
                    <ul className="divide-y divide-line">
                      {fixtures.map((fixture) => (
                        <li key={fixture.id}>
                          <FixtureCard fixture={fixture} showEditLink={showEditLink} />
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
