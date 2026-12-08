import Link from "next/link";

import Badge from "@/components/ui/badge";
import type { FixtureStatus, HomeOrAway } from "@/lib/db/models/fixture";
import {
  formatLondonDateTime,
  formatLondonTime,
} from "@/lib/fixtures/datetime";
import { formatTeamCode } from "@/lib/fixtures/team-label";

import { matchesHref } from "@/lib/matchweeks/url";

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


// One fixture row in a day's list. The whole row opens the fixture; the
// captain's edit link sits above that stretched link.
export default function FixtureCard({
  fixture,
  showEditLink = false,
}: FixtureCardProps) {
  return (
    <article className="relative grid grid-cols-[3rem_minmax(0,1fr)] gap-x-3 gap-y-2 px-4 py-3.5 transition-colors focus-within:bg-surface-muted hover:bg-surface-muted sm:grid-cols-[3.5rem_minmax(0,1fr)_auto] sm:items-center sm:gap-x-4 sm:px-5">
      <p className="pt-px text-sm font-semibold text-club-950 tabular-nums sm:pt-0">
        {formatLondonTime(fixture.date)}
      </p>

      <div className="min-w-0">
        <h4 className="text-base font-semibold text-club-950 lg:truncate">
          {fixture.status !== "draft" && fixture.status !== "cancelled" ? (
            <Link
              className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-club-600"
              href={matchesHref(fixture.date)}
            >
              <span className="text-club-700">
                {formatTeamCode(fixture.gender, fixture.teamNumber)}
              </span>{" "}
              vs {fixture.opponent}
            </Link>
          ) : (
            <>{formatTeamCode(fixture.gender, fixture.teamNumber)} vs {fixture.opponent}</>
          )}
        </h4>
        <p className="mt-0.5 text-sm text-muted lg:flex lg:gap-1">
          <span className="block truncate">{fixture.venue}</span>
          <span aria-hidden="true" className="hidden lg:inline">
            ·
          </span>
          <span className="block lg:shrink-0">
            Signup closes {formatLondonDateTime(fixture.availabilityDeadline)}
          </span>
        </p>
      </div>

      <div className="col-start-2 flex items-center gap-2 sm:col-start-auto">
        <Badge
          className="w-14 justify-center"
          variant={fixture.homeOrAway === "home" ? "club" : "neutral"}
        >
          {fixture.homeOrAway === "home" ? "Home" : "Away"}
        </Badge>
        <FixtureStatusBadge
          className="w-20 justify-center"
          status={fixture.status}
        />
        {showEditLink ? (
          <Link
            className="relative z-10 ml-auto w-10 text-right text-sm font-semibold text-club-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-club-600 sm:ml-2"
            href={`/fixtures/${fixture.id}/edit`}
          >
            Edit
          </Link>
        ) : null}
      </div>
    </article>
  );
}
