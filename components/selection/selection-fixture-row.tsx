import Link from "next/link";

import FixtureStatusBadge from "@/components/fixtures/fixture-status-badge";
import { formatLondonDateTime } from "@/lib/fixtures/datetime";
import { formatFixtureTitle } from "@/lib/fixtures/team-label";

// Keep fixture summary fields serializable and independent of Mongoose documents.
export type SelectionFixtureSummary = {
  fixture: {
    id: string;
    opponent: string;
    date: Date;
    venue: string;
    homeOrAway: "home" | "away";
    gender: "male" | "female";
    teamNumber: number;
    status: "open" | "closed";
  };
  available: number;
  unavailable: number;
  noResponse: number;
};

export default function SelectionFixtureRow({
  summary,
}: {
  summary: SelectionFixtureSummary;
}) {
  const { fixture } = summary;
  return (
    <li className="relative grid grid-cols-[minmax(0,1fr)_4.5rem_1rem] items-start gap-x-2 gap-y-2 rounded-control px-3 py-3 hover:bg-surface-muted focus-within:bg-surface-muted sm:px-4 lg:grid-cols-[minmax(0,1fr)_4.5rem_18rem_1rem] lg:items-center lg:gap-x-4">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-club-950">
          <Link
            className="wrap-anywhere underline-offset-4 hover:underline focus-visible:underline after:absolute after:inset-0 after:rounded-control focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-club-600"
            href={`/selection/${fixture.id}`}
          >
            {formatFixtureTitle(fixture)}
          </Link>
        </h2>
        <p className="mt-1 text-xs text-muted">
          <time dateTime={fixture.date.toISOString()}>{formatLondonDateTime(fixture.date)}</time>
          {" · "}{fixture.homeOrAway === "home" ? "Home" : "Away"}
        </p>
        <p className="truncate text-xs text-muted">{fixture.venue}</p>
      </div>
      <FixtureStatusBadge className="w-full justify-center" status={fixture.status} />
      <dl className="col-span-3 col-start-1 row-start-2 grid grid-cols-3 border-t border-line pt-2 text-center lg:col-span-1 lg:col-start-3 lg:row-start-1 lg:border-0 lg:pt-0">
        {[
          { label: "Available", count: summary.available },
          { label: "Unavailable", count: summary.unavailable },
          { label: "No response", count: summary.noResponse },
        ].map(({ label, count }) => (
          <div key={label}>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="text-sm font-semibold tabular-nums text-club-950">{count}</dd>
          </div>
        ))}
      </dl>
      <span aria-hidden="true" className="col-start-3 row-start-1 text-club-700 lg:col-start-4">→</span>
    </li>
  );
}
