import Badge from "@/components/ui/badge";
import Card from "@/components/ui/card";
import type { AvailabilityResponse } from "@/lib/db/models/availability-response";
import type { Fixture } from "@/lib/db/models/fixture";
import { saveAvailabilityAnswer, type AvailabilityActionState } from "@/app/availability/actions";
import { fixtureDetails } from "@/lib/fixtures/changes";
import { formatLondonDateTime } from "@/lib/fixtures/datetime";
import { formatFixtureTitle } from "@/lib/fixtures/team-label";
import FixtureResponseForm from "./fixture-response-form";

type FixtureResponseCardProps = {
  fixtureId: string;
  fixture: Fixture;
  savedResponse: AvailabilityResponse | null;
  locked: boolean;
};

// Show match context and the editable or final saved answer for one fixture.
export default function FixtureResponseCard({
  fixtureId,
  fixture,
  savedResponse,
  locked,
}: FixtureResponseCardProps) {
  const displayedDetails = fixtureDetails(fixture);
  async function saveAnswer(state: AvailabilityActionState, formData: FormData) {
    "use server";
    return saveAvailabilityAnswer(fixtureId, displayedDetails, state, formData);
  }

  return (
    <Card>
      <div className="grid grid-cols-[minmax(0,1fr)_3.5rem] items-start gap-3">
        <div className="min-w-0">
          <time className="block text-xs font-semibold text-muted" dateTime={fixture.date.toISOString()}>
            {formatLondonDateTime(fixture.date)}
          </time>
          <h2 className="mt-1 text-lg font-semibold break-words text-club-950">{formatFixtureTitle(fixture)}</h2>
          <p className="mt-1 text-sm break-words text-muted">{fixture.venue}</p>
          {!locked ? (
            <p className="mt-1 text-xs text-muted">
              Signup closes <time dateTime={fixture.availabilityDeadline.toISOString()}>{formatLondonDateTime(fixture.availabilityDeadline)}</time>
            </p>
          ) : null}
        </div>
        <Badge className="justify-center" variant={fixture.homeOrAway === "home" ? "club" : "neutral"}>
          {fixture.homeOrAway === "home" ? "Home" : "Away"}
        </Badge>
      </div>

      {locked ? (
        <div className="mt-3 rounded-control squircle bg-canvas px-3 py-2.5" role="status">
          <p className="text-sm font-semibold text-ink">
            Signup locked{fixture.status === "cancelled" ? " · Fixture cancelled" : ""}
          </p>
          {savedResponse ? (
            <p className="mt-1 text-sm text-muted">
              You said {savedResponse.status}
              {savedResponse.updatedAt
                ? `, updated ${formatLondonDateTime(savedResponse.updatedAt)}`
                : ""}
              {savedResponse.note ? `. Note: ${savedResponse.note}` : ""}.
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted">No answer was saved before signup closed.</p>
          )}
        </div>
      ) : (
        <div className="mt-3 border-t border-line pt-3">
          <FixtureResponseForm
            fixtureId={fixtureId}
            saveAnswer={saveAnswer}
            savedStatus={savedResponse?.status ?? null}
            savedNote={savedResponse?.note ?? ""}
          />
        </div>
      )}
    </Card>
  );
}