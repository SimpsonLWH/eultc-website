import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { getCurrentUser } from "@/lib/auth";
import { loadMemberFixture } from "@/lib/matchweeks/load";
import { matchesHref } from "@/lib/matchweeks/url";

type FixtureParams = { params: Promise<{ fixtureId: string }> };

export default function LegacyFixturePage({ params }: FixtureParams) {
  return <Suspense><LegacyFixtureRedirect params={params} /></Suspense>;
}

export function LegacyTeamSheetPage({ params }: FixtureParams) {
  return <Suspense><LegacyFixtureRedirect params={params} publishedOnly /></Suspense>;
}

async function LegacyFixtureRedirect({
  params,
  publishedOnly = false,
}: FixtureParams & { publishedOnly?: boolean }) {
  await connection();
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (user.role !== "admin" && !user.playerId) redirect("/auth/not-listed");

  const { fixtureId } = await params;
  const fixture = await loadMemberFixture(user, fixtureId);
  if (!fixture || (publishedOnly && (fixture.status === "draft" || fixture.status === "cancelled"))) {
    notFound();
  }
  return redirect(matchesHref(fixture.date));
}
