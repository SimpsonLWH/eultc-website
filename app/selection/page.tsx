// Keep the captain workspace request-rendered so fixture and response counts stay fresh.
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import SelectionFixtureRow, { type SelectionFixtureSummary } from "@/components/selection/selection-fixture-row";
import { getCurrentUser, requireAdmin } from "@/lib/auth";
import { playersEligibleForTeam } from "@/lib/availability/eligibility";
import { isSignupOpen } from "@/lib/dashboard/next-fixture";
import type { CurrentUser } from "@/lib/auth";
import { loadFixtureSelectionData, loadMemberFixtures } from "@/lib/matchweeks/load";

// Disable instant-navigation validation because this route depends on session authorization.
export const instant = false;

// Authorize at request time before exposing any fixture summary or response count.
export default async function SelectionPage() {
  // Session reads use request-specific cryptographic data and must not run during prerendering.
  await connection();
  const user = await getCurrentUser();
  if (user && user.role !== "admin") {
    redirect("/matches");
  }
  const admin = await requireAdmin();

  return (
    <Suspense fallback={<SelectionSkeleton />}>
      <SelectionContent admin={admin} />
    </Suspense>
  );
}

// Load only accepting or recently closed fixtures after enforcing captain access.
async function SelectionContent({ admin }: { admin: CurrentUser }) {
  const now = new Date();
  const allFixtures = await loadMemberFixtures(admin, "all", now);
  const recentCutoff = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  const fixtures = allFixtures.filter((fixture) => {
    if (fixture.status === "open") {
      return fixture.availabilityDeadline.getTime() >= recentCutoff;
    }
    // updatedAt provides the existing closest available definition of when a fixture was closed.
    return fixture.status === "closed" && fixture.updatedAt.getTime() >= recentCutoff;
  });
  const selectionData = await loadFixtureSelectionData(fixtures);
  const summaries = fixtures.map<SelectionFixtureSummary>((fixture) => {
    const eligiblePlayers = playersEligibleForTeam(selectionData.rankingsFor(fixture.gender), fixture.teamNumber);
    const eligiblePlayerIds = new Set(
      eligiblePlayers.map((player) => player.id)
    );
    const fixtureResponses = selectionData.responsesFor(String(fixture._id))
      .filter((response) => eligiblePlayerIds.has(String(response.playerId)));
    const available = fixtureResponses.filter(
      (response) => response.status === "available"
    ).length;
    const unavailable = fixtureResponses.filter(
      (response) => response.status === "unavailable"
    ).length;
    const status = isSignupOpen(fixture, now) ? "open" : "closed";

    return {
      fixture: {
        id: String(fixture._id),
        opponent: fixture.opponent,
        date: fixture.date,
        venue: fixture.venue,
        homeOrAway: fixture.homeOrAway,
        gender: fixture.gender,
        teamNumber: fixture.teamNumber,
        status,
      },
      available,
      unavailable,
      noResponse: eligiblePlayers.length - fixtureResponses.length,
    };
  });

  return (
    <div className="space-y-7">
      <header>
        <p className="text-xs font-semibold uppercase text-club-700">
          Match operations
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-club-950 sm:text-3xl">
          Response tracker
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
          Review availability responses and find active players who have not
          replied.
        </p>
      </header>

      {summaries.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-600">
          No fixtures are accepting responses or were closed in the last seven
          days.
        </p>
      ) : (
        <ul aria-label="Fixtures" className="divide-y divide-line rounded-surface border border-line bg-surface">
          {summaries.map((summary) => (
            <SelectionFixtureRow key={summary.fixture.id} summary={summary} />
          ))}
        </ul>
      )}

      <Link
        className="inline-flex text-sm font-semibold text-club-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-club-600"
        href="/fixtures"
      >
        View all fixtures
      </Link>
    </div>
  );
}

// Reserve the shape of the fixture list until request-time data is ready.
function SelectionSkeleton() {
  return (
    <div aria-busy="true" className="space-y-6">
      <div className="h-24 max-w-2xl rounded-md bg-white" />
      <div className="space-y-2">
        <div className="h-24 rounded-surface bg-surface lg:h-16" />
        <div className="h-24 rounded-surface bg-surface lg:h-16" />
      </div>
    </div>
  );
}
