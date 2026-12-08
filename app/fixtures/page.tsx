import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import FixtureTimeline from "@/components/fixtures/fixture-timeline";
import { getCurrentUser } from "@/lib/auth";
import { isSignupOpen } from "@/lib/dashboard/next-fixture";
import { loadMemberFixtures } from "@/lib/matchweeks/load";

// Session-gated route: opt out of instant-navigation validation (Next 16,
// Cache Components). The skeleton still streams, but the branch on the
// session cannot be rendered during validation.
export const instant = false;

// Configure the shared placeholder shell for the season fixture list.
export default function FixturesPage() {
  return (
    <Suspense fallback={<FixturesSkeleton />}>
      <FixturesContent />
    </Suspense>
  );
}

async function FixturesContent() {
  await connection();

  const user = await getCurrentUser();
  if (!user) {
    // The fixture list is member-only; visitors get the club landing page.
    redirect("/sign-in");
  }
  const isAdmin = user.role === "admin";

  const now = new Date();
  const [upcoming, past] = await Promise.all([
    loadMemberFixtures(user, "upcoming", now),
    loadMemberFixtures(user, "past", now),
  ]);

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase text-club-700">
            Clubhouse
          </p>
          <h1 className="mt-2 text-2xl font-semibold text-club-950 sm:text-3xl">
            Fixtures
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
            The season schedule, home and away, with the signup deadline for
            each matchweek.
          </p>
        </div>
        {isAdmin ? (
          <Link
            className="inline-flex min-h-10 items-center justify-center self-start rounded-surface squircle bg-club-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-club-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-club-600 sm:self-auto"
            href="/fixtures/new"
          >
            New fixture
          </Link>
        ) : null}
      </header>

      <FixtureSection
        emptyText="No upcoming fixtures yet."
        fixtures={upcoming}
        now={now}
        showEditLink={isAdmin}
        title="Upcoming"
      />
      <FixtureSection
        emptyText="No past fixtures yet."
        fixtures={past}
        now={now}
        showEditLink={isAdmin}
        title="Past"
      />
    </div>
  );
}

type FixtureSectionProps = {
  title: string;
  emptyText: string;
  fixtures: Awaited<ReturnType<typeof loadMemberFixtures>>;
  now: Date;
  showEditLink: boolean;
};

function FixtureSection({
  title,
  emptyText,
  fixtures,
  now,
  showEditLink,
}: FixtureSectionProps) {
  return (
    <section aria-label={title} className="space-y-4">
      <h2 className="text-lg font-semibold text-club-950">{title}</h2>
      {fixtures.length === 0 ? (
        <p className="rounded-surface squircle border border-dashed border-control bg-surface p-5 text-sm text-muted">
          {emptyText}
        </p>
      ) : (
        <FixtureTimeline
          fixtures={fixtures.map((fixture) => ({
            id: String(fixture._id),
            opponent: fixture.opponent,
            date: fixture.date,
            venue: fixture.venue,
            homeOrAway: fixture.homeOrAway,
            gender: fixture.gender,
            teamNumber: fixture.teamNumber,
            availabilityDeadline: fixture.availabilityDeadline,
            signupClosedManually: fixture.status === "closed",
            status: fixture.status === "open" && !isSignupOpen(fixture, now) ? "closed" : fixture.status,
          }))}
          showEditLink={showEditLink}
        />
      )}
    </section>
  );
}

function FixturesSkeleton() {
  return (
    <div aria-busy="true" className="space-y-8">
      <div className="h-28 max-w-3xl rounded-surface squircle bg-surface" />
      <div className="space-y-4">
        <div className="h-6 w-32 rounded bg-surface" />
        <div className="h-36 rounded-surface squircle bg-surface sm:ml-[10rem]" />
        <div className="h-36 rounded-surface squircle bg-surface sm:ml-[10rem]" />
      </div>
    </div>
  );
}
