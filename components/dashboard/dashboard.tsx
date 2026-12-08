import Link from "next/link";

import FixtureChangeNotice from "@/components/availability/fixture-change-notice";
import DateTile from "@/components/fixtures/date-tile";
import Badge from "@/components/ui/badge";
import type { CurrentUser } from "@/lib/auth";
import { eligibleTeams } from "@/lib/availability/eligibility";
import { isSignupOpen, selectNextEligibleFixture } from "@/lib/dashboard/next-fixture";
import { listPlayerResponses, listRankings } from "@/lib/db";
import type { AvailabilityStatus } from "@/lib/db/models/availability-response";
import { unseenFixtureChanges } from "@/lib/fixtures/changes";
import { formatLondonDate, formatLondonDateInput, formatLondonTime, londonCalendarDay } from "@/lib/fixtures/datetime";
import { formatFixtureTitle, formatTeamCode } from "@/lib/fixtures/team-label";
import { loadMemberFixtures } from "@/lib/matchweeks/load";
import { matchesHref } from "@/lib/matchweeks/url";
import { SQUAD_LABELS } from "@/lib/rankings/squad";

const PREVIEW_LIMIT = 5;

export default async function Dashboard({ user }: { user: CurrentUser }) {
  const now = new Date();
  const isAdmin = user.role === "admin";
  const [fixtures, rankings] = await Promise.all([
    loadMemberFixtures(user, "upcoming", now),
    user.squad ? listRankings(user.squad) : [],
  ]);
  const rank = rankings.find(({ id }) => id === user.playerId)?.rankingPosition;
  const teams = eligibleTeams(rank ?? 0);
  const ownTeam = teams.at(-1);
  const published = fixtures.filter(({ status }) => status !== "draft" && status !== "cancelled");
  const relevant = ownTeam !== undefined
    ? published.filter(({ gender }) => gender === user.squad)
    : isAdmin ? published : [];
  const next = rank !== undefined
    ? selectNextEligibleFixture(relevant, rank, now)
    : relevant[0];
  const week = next && formatLondonDateInput(next.date);
  const rows = week ? relevant.filter((fixture) =>
    (ownTeam === undefined || teams.includes(fixture.teamNumber)) &&
    formatLondonDateInput(fixture.date) === week
  ).sort((a, b) =>
    Number(b.teamNumber === ownTeam) - Number(a.teamNumber === ownTeam) ||
    a.date.getTime() - b.date.getTime() || a.teamNumber - b.teamNumber
  ) : [];
  const visibleRows = rows.slice(0, PREVIEW_LIMIT);
  const responses = visibleRows.length && user.playerId && rank !== undefined
    ? await listPlayerResponses(user.playerId, visibleRows.map(({ _id }) => String(_id))) : [];
  const answers = new Map(responses.map((response) => [String(response.fixtureId), response]));
  const pendingCount = rank === undefined ? 0 : visibleRows.filter((fixture) =>
    isSignupOpen(fixture, now) && !answers.has(String(fixture._id))
  ).length;
  const matchday = next ? londonCalendarDay(next.date) : null;

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-club-950">Home</h1>
        <dl className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <div className="flex gap-1.5">
            <dt className="text-muted">Squad</dt>
            <dd className="font-semibold">{user.squad ? SQUAD_LABELS[user.squad] : isAdmin ? "Both squads" : "Not assigned"}</dd>
          </div>
          {user.playerId && (
            <>
              <div className="flex gap-1.5">
                <dt className="text-muted">Team</dt>
                <dd className="font-semibold">{ownTeam && user.squad ? formatTeamCode(user.squad, ownTeam) : "Not assigned"}</dd>
              </div>
              <div className="flex gap-1.5">
                <dt className="text-muted">Rank</dt>
                <dd className="font-semibold">{rank === undefined ? "Not ranked" : `#${rank} of ${rankings.length}`}</dd>
              </div>
            </>
          )}
        </dl>
      </header>

      <section aria-labelledby="home-matchday" className="overflow-hidden rounded-surface squircle border border-line bg-surface">
        <header className="flex items-center gap-3 border-b border-line bg-surface-muted px-3 py-3 sm:px-4">
          {next ? <DateTile date={next.date} /> : null}
          <div className="min-w-0">
            <h2 id="home-matchday" className="text-xs font-semibold uppercase tracking-wide text-club-700">Next matchday</h2>
            {next && matchday ? (
              <time dateTime={week || undefined} aria-label={formatLondonDate(next.date)} className="block text-2xl/7 font-semibold tracking-tight text-club-950">
                {matchday.weekday}
              </time>
            ) : null}
          </div>
        </header>
        {rows.length ? (
          <ul aria-label="Upcoming fixtures" className="divide-y divide-line">
            {visibleRows.map((fixture) => {
              const fixtureId = String(fixture._id);
              const answer = answers.get(fixtureId);
              const status = availabilityLabel(isSignupOpen(fixture, now), answer?.status, rank !== undefined);
              const changes = unseenFixtureChanges(fixture, answer);
              return (
                <li key={fixtureId} className="grid grid-cols-[2.5rem_minmax(0,1fr)_6.25rem] items-center gap-2 px-3 py-2 sm:px-4">
                  <time dateTime={fixture.date.toISOString()} className="text-xs font-semibold text-club-800">{formatLondonTime(fixture.date)}</time>
                  <div className="min-w-0 wrap-anywhere">
                    <p className="text-sm font-semibold text-club-950">{formatFixtureTitle(fixture)}</p>
                    <p className="text-xs leading-5 text-muted">{fixture.homeOrAway === "home" ? "Home" : "Away"} · {fixture.venue}</p>
                  </div>
                  <Badge className="justify-center text-center" variant={status === "Available" || status === "Signup open" ? "club" : "neutral"}>
                    {status}
                  </Badge>
                  {changes.length > 0 ? (
                    <div className="col-span-full">
                      <FixtureChangeNotice fixtureId={fixtureId} fixture={fixture} changes={changes} />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="px-3 py-3 text-sm sm:px-4">
            {rank === undefined && !isAdmin ? (
              <p className="text-muted">Your team and fixtures appear once a captain adds you to the rankings.</p>
            ) : (
              <p className="font-medium text-club-950">No upcoming fixtures</p>
            )}
          </div>
        )}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 sm:px-4">
          {rows.length > 0 ? (
            <p className="text-xs text-muted">
              {pendingCount > 0 ? <strong className="font-semibold text-club-800">{pendingCount} to answer</strong> : null}
              {pendingCount > 0 && (rows.length > PREVIEW_LIMIT) ? " · " : null}
              {rows.length > PREVIEW_LIMIT ? `+${rows.length - PREVIEW_LIMIT} more in Matches` : null}
            </p>
          ) : null}
          <Link
            href={matchesHref(week || undefined)}
            className="ml-auto inline-flex min-h-11 items-center rounded-control squircle bg-club-700 px-4 text-sm font-semibold text-white hover:bg-club-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-club-600"
          >
            {pendingCount > 0 ? "Set availability" : "Open Matches"}
          </Link>
        </footer>
      </section>
    </div>
  );
}

function availabilityLabel(open: boolean, answer: AvailabilityStatus | undefined, ranked: boolean) {
  if (answer === "available") return "Available";
  if (answer === "unavailable") return "Unavailable";
  if (!open) return "Signup closed";
  if (!ranked) return "Signup open";
  return "Not answered";
}
