import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";

import EmptyState from "@/components/team-sheet/empty-state";
import MatchweekSheet from "@/components/team-sheet/matchweek-sheet";
import { getCurrentUser } from "@/lib/auth";
import { loadDisplayMatchweek } from "@/lib/team-sheet/load";

export const metadata: Metadata = {
  title: "Team sheet",
};

// Session-gated route: opt out of instant-navigation validation (Next 16,
// Cache Components). The skeleton still streams, but the branch on the
// session cannot be rendered during validation.
export const instant = false;

// Team sheets stay inside the club: sign-in is required before the page renders.
export default function TeamSheetPage({ searchParams }: PageProps<"/team-sheet">) {
  return (
    <Suspense
      fallback={
        <div
          aria-busy="true"
          className="min-h-64 rounded-surface squircle bg-surface"
        />
      }
    >
      <TeamSheetContent searchParams={searchParams} />
    </Suspense>
  );
}

async function TeamSheetContent({ searchParams }: Pick<PageProps<"/team-sheet">, "searchParams">) {
  await connection();
  const user = await getCurrentUser();
  if (!user) {
    redirect("/sign-in");
  }
  if (user.role !== "admin" && !user.playerId) {
    redirect("/auth/not-listed");
  }

  const { week } = await searchParams;
  const sheets = await loadDisplayMatchweek(user, week);

  if (!sheets) {
    if (week !== undefined) {
      notFound();
    }
    return (
      <EmptyState
        title="No matchweeks yet"
        description="The team sheet appears here once the captains publish a fixture. Check the fixture list for what's coming up."
      />
    );
  }

  return (
    <div className="space-y-7">
      {sheets.map(({ matchweek, selection, playersById, lastPlayed }) => (
        <MatchweekSheet
          key={matchweek.key}
          matchweek={matchweek}
          selection={selection}
          playersById={playersById}
          currentPlayerId={user.playerId}
          isAdmin={user.role === "admin"}
          lastPlayed={lastPlayed}
        />
      ))}
    </div>
  );
}
