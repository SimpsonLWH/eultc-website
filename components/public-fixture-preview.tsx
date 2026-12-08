import { formatLondonDate, formatLondonTime } from "@/lib/fixtures/datetime";
import { formatFixtureTitle } from "@/lib/fixtures/team-label";
import type { loadPublicNextMatchweek } from "@/lib/matchweeks/load";

import styles from "./club-landing.module.css";

export type PublicMatchweek = Awaited<ReturnType<typeof loadPublicNextMatchweek>>;
type ScheduledMatchweek = NonNullable<PublicMatchweek>;

export const PUBLIC_FIXTURE_PREVIEW_SIZE = 2;

export function PublicFixturePreview({
  matchweek,
  showFullSchedule,
}: {
  matchweek: PublicMatchweek | undefined;
  showFullSchedule: boolean;
}) {
  const now = new Date();
  const fixtures = matchweek?.fixtures ?? [];
  const preview = [
    ...fixtures.filter(({ date }) => date >= now),
    ...fixtures.filter(({ date }) => date < now),
  ].slice(0, PUBLIC_FIXTURE_PREVIEW_SIZE);

  return (
    <section
      className={styles.heroWeek}
      id={showFullSchedule ? undefined : "this-week"}
      aria-labelledby="fixture-preview-title"
    >
      <div className={styles.fixtureHeader}>
        <h2 id="fixture-preview-title" className={styles.heroWeekTitle}>Next fixtures</h2>
        {matchweek ? (
          <time className={styles.fixtureDate} dateTime={matchweek.week}>
            {formatLondonDate(matchweek.fixtures[0].date)}
          </time>
        ) : null}
      </div>
      {matchweek ? (
        <>
          <FixtureList fixtures={preview} />
          {showFullSchedule ? (
            <a className={styles.inlineLink} href="#this-week">
              View all {matchweek.fixtures.length} fixtures <span aria-hidden="true">↓</span>
            </a>
          ) : null}
        </>
      ) : (
        <p className={styles.fixtureMessage}>
          {matchweek === null ? "No upcoming BUCS fixtures." : "Fixtures are temporarily unavailable."}
        </p>
      )}
    </section>
  );
}

export function PublicFixtureSchedule({ matchweek }: { matchweek: ScheduledMatchweek }) {
  return (
    <section id="this-week" aria-labelledby="fixture-schedule-title" className={styles.fixtureSchedule}>
      <div className={styles.sectionFrame}>
        <div className={styles.fixtureHeader}>
          <h2 id="fixture-schedule-title" className={styles.fixtureScheduleTitle}>Matchday schedule</h2>
          <time className={styles.fixtureDate} dateTime={matchweek.week}>
            {formatLondonDate(matchweek.fixtures[0].date)}
          </time>
        </div>
        <FixtureList fixtures={matchweek.fixtures} />
      </div>
    </section>
  );
}

function FixtureList({ fixtures }: { fixtures: ScheduledMatchweek["fixtures"] }) {
  return (
    <ul className={styles.fixtureList} role="list" aria-label="Scheduled fixtures">
      {fixtures.map((fixture, index) => (
        <li key={index}>
          <time className={styles.fixtureTime} dateTime={fixture.date.toISOString()}>{formatLondonTime(fixture.date)}</time>
          <div className={styles.fixtureDetails}>
            <h3>{formatFixtureTitle(fixture)}</h3>
            <p>{fixture.venue}</p>
          </div>
          <span className={styles.fixtureLocation} data-home={fixture.homeOrAway === "home"}>
            {fixture.homeOrAway === "home" ? "Home" : "Away"}
          </span>
        </li>
      ))}
    </ul>
  );
}
