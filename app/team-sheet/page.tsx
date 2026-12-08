import { redirect } from "next/navigation";
import { Suspense } from "react";

import { isWeekDate, matchesHref } from "@/lib/matchweeks/url";

export const instant = false;

export default function TeamSheetPage({ searchParams }: PageProps<"/team-sheet">) {
  return <Suspense><TeamSheetRedirect searchParams={searchParams} /></Suspense>;
}

async function TeamSheetRedirect({ searchParams }: Pick<PageProps<"/team-sheet">, "searchParams">) {
  const { week } = await searchParams;
  return redirect(matchesHref(isWeekDate(week) ? week : undefined));
}
