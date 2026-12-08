import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";

import EmptyState from "@/components/team-sheet/empty-state";
import MatchweekSheet from "@/components/team-sheet/matchweek-sheet";
import { getCurrentUser } from "@/lib/auth";
import { formatLondonDateInput } from "@/lib/fixtures/datetime";
import { loadMemberFixture, loadMemberMatchweek } from "@/lib/matchweeks/load";
import { loadMatchweekSheet } from "@/lib/team-sheet/load";

export const metadata: Metadata = {
  title: "Team sheet",
};

// Session-gated route: opt out of instant-navigation validation (Next 16,
// Cache Components).
export const instant = false;

export default function FixtureTeamSheetPage({
  params,
}: {
  params: PageProps<"/fixtures/[fixtureId]/team-sheet">["params"];
}) {
  return (
    <Suspense
      fallback={
        <div
          aria-busy="true"
          className="min-h-64 rounded-surface squircle bg-surface"
        />
      }
    >
      <FixtureTeamSheet params={params} />
    </Suspense>
  );
}

async function FixtureTeamSheet({
  params,
}: {
  params: PageProps<"/fixtures/[fixtureId]/team-sheet">["params"];
}) {
  await connection();
  const user = await getCurrentUser();
  if (!user) {
    redirect("/sign-in");
  }
  if (user.role !== "admin" && !user.playerId) {
    redirect("/auth/not-listed");
  }
  const { fixtureId } = await params;

  const fixture = await loadMemberFixture(user, fixtureId);
  if (!fixture) {
    notFound();
  }
  const now = new Date();
  const day = await loadMemberMatchweek(user, formatLondonDateInput(fixture.date), now);
  const storedFixtureId = String(fixture._id);
  const matchweek = day?.groups.find((group) =>
    group.fixtures.some((item) => String(item._id) === storedFixtureId)
  );

  if (!matchweek) {
    return (
      <div className="space-y-6">
        <Link
          className="text-sm font-semibold text-club-700 underline-offset-4 hover:underline"
          href={`/fixtures/${fixtureId}`}
        >
          ← Back to fixture
        </Link>
        <EmptyState
          title="No published sheet for this fixture"
          description="The sheet shows once this fixture's matchweek has published teams to display."
        />
      </div>
    );
  }

  const { selection, playersById, lastPlayed } = await loadMatchweekSheet(matchweek, now);

  return (
    <div className="space-y-6">
      <Link
        className="text-sm font-semibold text-club-700 underline-offset-4 hover:underline"
        href={`/fixtures/${fixtureId}`}
      >
        ← Back to fixture
      </Link>
      <MatchweekSheet
        matchweek={matchweek}
        selection={selection}
        playersById={playersById}
        currentPlayerId={user.playerId}
        isAdmin={user.role === "admin"}
        focusFixtureId={fixtureId}
        lastPlayed={lastPlayed}
      />
    </div>
  );
}
