import Link from "next/link";

import Badge from "@/components/ui/badge";
import { MapPinIcon } from "@/components/ui/icons";
import type { FixtureStatus, HomeOrAway } from "@/lib/db/models/fixture";
import {
  formatLondonDateTime,
  formatLondonTime,
} from "@/lib/fixtures/datetime";
import { formatTeamLabel } from "@/lib/fixtures/team-label";

import FixtureStatusBadge from "./fixture-status-badge";

export type FixtureCardData = {
  id: string;
  opponent: string;
  date: Date;
  venue: string;
  homeOrAway: HomeOrAway;
  gender: "male" | "female";
  teamNumber: number;
  availabilityDeadline: Date;
  status: FixtureStatus;
};

type FixtureCardProps = {
  fixture: FixtureCardData;
  showEditLink?: boolean;
};

// One fixture in the schedule timeline. The whole card opens the fixture; the
// captain's edit link sits above that stretched link.
export default function FixtureCard({
  fixture,
  showEditLink = false,
}: FixtureCardProps) {
  return (
    <article className="relative flex gap-4 rounded-surface squircle border border-line bg-surface p-4 transition-colors focus-within:border-club-300 hover:border-club-300 sm:p-5">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-muted tabular-nums">
          {formatLondonTime(fixture.date)}
        </p>
        <h4 className="mt-0.5 text-lg font-semibold text-club-950">
          <Link
            className="after:absolute after:inset-0 after:rounded-surface focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-club-600"
            href={`/fixtures/${fixture.id}`}
          >
            {fixture.opponent}
          </Link>
        </h4>
        <p className="mt-1 text-sm text-muted">
          {formatTeamLabel(fixture.gender, fixture.teamNumber)}
        </p>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
          <MapPinIcon className="size-4 shrink-0" />
          <span className="min-w-0 truncate">{fixture.venue}</span>
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Badge variant={fixture.homeOrAway === "home" ? "club" : "neutral"}>
            {fixture.homeOrAway === "home" ? "Home" : "Away"}
          </Badge>
          <FixtureStatusBadge status={fixture.status} />
          <span className="text-xs text-muted">
            Signup closes {formatLondonDateTime(fixture.availabilityDeadline)}
          </span>
        </div>
      </div>

      {showEditLink ? (
        <Link
          className="relative z-10 self-start text-sm font-semibold text-club-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-club-600"
          href={`/fixtures/${fixture.id}/edit`}
        >
          Edit
        </Link>
      ) : null}
    </article>
  );
}
