import Link from "next/link";

import Badge from "@/components/ui/badge";
import Card from "@/components/ui/card";
import type { CurrentUser } from "@/lib/auth";
import { eligibleTeams } from "@/lib/availability/eligibility";
import { isSignupOpen, selectNextEligibleFixture } from "@/lib/dashboard/next-fixture";
import { listPlayerResponses, listRankings } from "@/lib/db";
import type { AvailabilityStatus } from "@/lib/db/models/availability-response";
import { formatLondonDate, formatLondonDateInput, formatLondonTime } from "@/lib/fixtures/datetime";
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
  const responses = rows.length && user.playerId && rank !== undefined
    ? await listPlayerResponses(user.playerId) : [];
  const answers = new Map(responses.map(({ fixtureId, status }) => [String(fixtureId), status]));
  const visibleRows = rows.slice(0, PREVIEW_LIMIT);
  const needsAnswer = rank !== undefined && visibleRows.some((fixture) =>
    isSignupOpen(fixture, now) && !answers.has(String(fixture._id))
  );

  return (
    <div className="mx-auto max-w-2xl space-y-4">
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

      <Card>
        <section aria-labelledby="home-matchweek">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <h2 id="home-matchweek" className="text-xs font-semibold uppercase tracking-wide text-club-700">Next matchweek</h2>
              {next ? <time dateTime={week || undefined} className="block text-2xl/7 font-semibold tracking-tight text-club-950">{formatLondonDate(next.date)}</time> : null}
            </div>
            <Link
              href={matchesHref(week || undefined)}
              className="inline-flex min-h-11 items-center rounded-control squircle bg-club-700 px-4 text-sm font-semibold text-white hover:bg-club-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-club-600"
            >
              {needsAnswer ? "Set availability" : "Open Matches"}
            </Link>
          </div>
          {rows.length ? (
            <>
              <ul aria-label="Upcoming fixtures" className="mt-3 divide-y divide-line border-t border-line">
                {visibleRows.map((fixture) => {
                  const status = availabilityLabel(isSignupOpen(fixture, now), answers.get(String(fixture._id)), rank !== undefined);
                  return (
                    <li key={String(fixture._id)} className="grid grid-cols-[minmax(0,1fr)_6.5rem] items-center gap-2 py-2.5">
                      <div className="min-w-0 wrap-anywhere">
                        <p className="text-sm font-semibold text-club-950">{formatFixtureTitle(fixture)}</p>
                        <p className="text-xs leading-5 text-muted">
                          <time dateTime={fixture.date.toISOString()} className="font-medium tabular-nums">{formatLondonTime(fixture.date)}</time>
                          {" · "}{fixture.homeOrAway === "home" ? "Home" : "Away"} · {fixture.venue}
                        </p>
                      </div>
                      <Badge className="justify-center text-center" variant={status === "Available" || status === "Signup open" ? "club" : "neutral"}>
                        {status}
                      </Badge>
                    </li>
                  );
                })}
              </ul>
              {rows.length > PREVIEW_LIMIT ? <p className="mt-2 text-sm text-muted">+{rows.length - PREVIEW_LIMIT} more in Matches</p> : null}
            </>
          ) : (
            <div className="mt-3 border-t border-line pt-3 text-sm">
              {rank === undefined && !isAdmin ? (
                <p className="text-muted">Your team and fixtures appear once a captain adds you to the rankings.</p>
              ) : (
                <p className="font-medium text-club-950">No upcoming fixtures</p>
              )}
            </div>
          )}
        </section>
      </Card>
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
