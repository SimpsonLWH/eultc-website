import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import FixtureChangeNotice from "@/components/availability/fixture-change-notice";
import FixtureResponseCard from "@/components/availability/fixture-response-card";
import MatchweekSheet from "@/components/team-sheet/matchweek-sheet";
import Card from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth";
import { formatLondonDate, formatLondonDateInput } from "@/lib/fixtures/datetime";
import { formatFixtureTitle } from "@/lib/fixtures/team-label";
import { matchesHref } from "@/lib/matchweeks/url";
import { loadDisplayMatchweek } from "@/lib/team-sheet/load";

export const metadata: Metadata = { title: "Matches" };
export const instant = false;

const linkClass = "inline-flex min-h-10 items-center font-semibold text-club-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-club-600";
const weekLinkClass = "inline-flex min-h-11 items-center gap-1 rounded-control px-2.5 text-sm font-semibold text-club-700 hover:bg-club-50 focus-visible:outline-2 focus-visible:outline-club-600";

export default function MatchesPage({ searchParams }: PageProps<"/matches">) {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight text-club-950">Matches</h1>
      <Suspense fallback={<div aria-busy="true" className="min-h-64 rounded-surface squircle bg-surface" />}>
        <MatchweekContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function MatchweekContent({ searchParams }: Pick<PageProps<"/matches">, "searchParams">) {
  await connection();
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const isAdmin = user.role === "admin";
  if (!isAdmin && !user.playerId) redirect("/auth/not-listed");

  const { week } = await searchParams;
  const { display, lockedResponses, changedFixtures } = await loadDisplayMatchweek(user, week);
  const changes = changedFixtures.length > 0 ? (
    <section aria-labelledby="fixture-updates" className="space-y-2">
      <h2 id="fixture-updates" className="font-semibold text-club-950">Fixture updates</h2>
      <ul className="divide-y divide-line">
        {changedFixtures.map(({ fixture, changes }) => {
          const fixtureId = String(fixture._id);
          return (
            <li key={fixtureId} className="space-y-1 py-2">
              <Link href={matchesHref(fixture.date)} className={linkClass}>{formatFixtureTitle(fixture)}</Link>
              <FixtureChangeNotice fixtureId={fixtureId} fixture={fixture} changes={changes} />
            </li>
          );
        })}
      </ul>
    </section>
  ) : null;
  const history = lockedResponses.length > 0 ? (
    <details className="space-y-4 rounded-surface squircle border border-line bg-surface p-4">
      <summary className="cursor-pointer font-semibold text-club-700">Your locked responses</summary>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {lockedResponses.map(({ fixture, response }) => (
          <FixtureResponseCard key={String(fixture._id)} fixtureId={String(fixture._id)}
            fixture={fixture} locked savedResponse={response} />
        ))}
      </div>
    </details>
  ) : null;
  if (!display) {
    return (
      <>
        {changes}
        <Card>
          <h2 className="font-semibold text-club-950">
            {week === undefined ? "No matchweeks yet" : "Matchweek unavailable"}
          </h2>
          {week !== undefined ? <Link className={linkClass} href="/matches">Go to current matchweek</Link> : null}
        </Card>
        {history}
      </>
    );
  }

  const { date, previousWeek, nextWeek, availability, sheets } = display;
  const cards = availability?.entries.map(({ fixture, open, response }) => (
    <FixtureResponseCard key={String(fixture._id)} fixtureId={String(fixture._id)}
      fixture={fixture} locked={!open} savedResponse={response} />
  ));
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
        <h2 className="text-2xl font-semibold tracking-tight text-club-950">
          <time dateTime={formatLondonDateInput(date)}>{formatLondonDate(date)}</time>
        </h2>
        {previousWeek || nextWeek || week !== undefined ? (
          <nav aria-label="Matchweeks" className="flex flex-wrap items-center gap-0.5">
            {previousWeek ? <Link aria-label="Previous week" className={weekLinkClass} href={matchesHref(previousWeek)}><span aria-hidden="true">←</span> Previous</Link> : null}
            {week !== undefined ? <Link aria-label="Current matchweek" className={weekLinkClass} href="/matches">Current</Link> : null}
            {nextWeek ? <Link aria-label="Next week" className={weekLinkClass} href={matchesHref(nextWeek)}>Next <span aria-hidden="true">→</span></Link> : null}
          </nav>
        ) : null}
      </div>

      {changes}

      {availability?.state === "ineligible" ? (
        <Card><p>You’re not eligible for any fixtures this matchweek.</p></Card>
      ) : null}
      {availability?.state === "pending" || availability?.state === "closed" ? (
        <section aria-label="Availability" className="space-y-4">
          <div className="space-y-1">
            <h3 className="text-lg font-semibold tracking-tight text-club-950">Your availability</h3>
            <p className="text-sm text-muted">
              {availability.state === "closed"
                ? "Signup has closed for a fixture you haven’t answered. The team sheet is locked."
                : "Answer every eligible fixture to see the team sheet."}
            </p>
          </div>
          <div className="grid items-start gap-4 lg:grid-cols-2">{cards}</div>
        </section>
      ) : null}

      {sheets.map(({ matchweek, selection, playersById, isPast }, index) => (
        <MatchweekSheet key={matchweek.key} matchweek={matchweek} selection={selection}
          playersById={playersById} currentPlayerId={user.playerId} isAdmin={isAdmin}
          isPast={isPast} showSelectionAction={index === 0} />
      ))}

      {availability?.state === "complete" ? (
        <details className="space-y-4 rounded-surface squircle border border-line bg-surface p-4">
          <summary className="cursor-pointer font-semibold text-club-700">
            {availability.entries.some(({ open }) => open) ? "Edit availability" : "View your answers"}
          </summary>
          <div className="grid items-start gap-4 lg:grid-cols-2">{cards}</div>
        </details>
      ) : null}
      {history}
    </div>
  );
}
