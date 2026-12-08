import { markFixtureChangesSeen } from "@/app/availability/actions";
import type { Fixture } from "@/lib/db/models/fixture";
import { fixtureDetailsKey } from "@/lib/fixtures/changes";

export default function FixtureChangeNotice({ fixtureId, fixture, changes }: {
  fixtureId: string;
  fixture: Fixture;
  changes: string[];
}) {
  return (
    <form action={markFixtureChangesSeen.bind(null, fixtureId, fixtureDetailsKey(fixture))}
      className="flex flex-wrap items-baseline gap-x-2 rounded-control bg-club-100 px-2 text-xs leading-5 text-club-950">
      <p className="min-w-0 flex-1 wrap-anywhere py-1">Changed: {changes.join(" · ")}</p>
      <button type="submit" className="min-h-8 shrink-0 font-semibold underline underline-offset-2">
        Mark seen
      </button>
    </form>
  );
}
