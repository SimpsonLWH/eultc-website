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
import { formatLondonDate } from "@/lib/fixtures/datetime";
import { formatFixtureTitle } from "@/lib/fixtures/team-label";
import { matchesHref } from "@/lib/matchweeks/url";
import { loadDisplayMatchweek } from "@/lib/team-sheet/load";

export const metadata: Metadata = { title: "Matches" };
export const instant = false;

const linkClass = "inline-flex min-h-10 items-center font-semibold text-club-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-club-600";

export default function MatchesPage({ searchParams }: PageProps<"/matches">) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-club-950 sm:text-3xl">Matches</h1>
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-club-950">{formatLondonDate(date)}</h2>
        <nav aria-label="Matchweeks" className="flex flex-wrap gap-x-4 text-sm">
          {previousWeek ? <Link className={linkClass} href={matchesHref(previousWeek)}>← Previous week</Link> : null}
          {nextWeek ? <Link className={linkClass} href={matchesHref(nextWeek)}>Next week →</Link> : null}
        </nav>
      </div>

      {changes}

      {availability?.state === "ineligible" ? (
        <Card><p>You’re not eligible for any fixtures this matchweek.</p></Card>
      ) : null}
      {availability?.state === "pending" || availability?.state === "closed" ? (
        <section aria-label="Availability" className="space-y-4">
          <p className="font-semibold text-club-950">
            {availability.state === "closed"
              ? "Signup has closed for a fixture you haven’t answered. The team sheet is locked."
              : "Answer every eligible fixture to see the team sheet."}
          </p>
          <div className="grid items-start gap-4 lg:grid-cols-2">{cards}</div>
        </section>
      ) : null}

      {sheets.map(({ matchweek, selection, playersById, lastPlayed }, index) => (
        <MatchweekSheet key={matchweek.key} matchweek={matchweek} selection={selection}
          playersById={playersById} currentPlayerId={user.playerId} isAdmin={isAdmin}
          lastPlayed={lastPlayed} showSelectionAction={index === 0} />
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
