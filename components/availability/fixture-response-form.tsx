"use client";

import { useActionState } from "react";

import Button from "@/components/ui/button";
import type { AvailabilityStatus } from "@/lib/db/models/availability-response";
import type { AvailabilityActionState } from "@/app/availability/actions";

type FixtureResponseFormProps = {
  fixtureId: string;
  saveAnswer: (state: AvailabilityActionState, formData: FormData) => Promise<AvailabilityActionState>;
  savedStatus: AvailabilityStatus | null;
  savedNote: string;
};

// Use pressed buttons for one-tap answers while keeping form status accessible by keyboard.
export default function FixtureResponseForm({
  fixtureId,
  saveAnswer,
  savedStatus,
  savedNote,
}: FixtureResponseFormProps) {
  const [state, formAction, pending] = useActionState<
    AvailabilityActionState,
    FormData
  >(saveAnswer, null);
  const currentStatus = state?.status ?? savedStatus;

  return (
    <form action={formAction} className="space-y-2">
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-ink">Can you play?</legend>
        <div className="grid grid-cols-2 gap-3">
          {(["available", "unavailable"] as const).map((answer) => (
            <Button
              key={answer}
              aria-pressed={currentStatus === answer}
              className="w-full capitalize"
              disabled={pending}
              name="status"
              type="submit"
              value={answer}
              variant={currentStatus === answer ? "primary" : "secondary"}
            >
              {answer}
            </Button>
          ))}
        </div>
      </fieldset>

      {state?.error ? (
        <p className="text-sm font-medium text-red-700" role="alert">
          {state.error}
        </p>
      ) : null}
      {state?.message ? (
        <p className="text-sm font-medium text-emerald-800" role="status">
          {state.message}
        </p>
      ) : null}
      <details>
        <summary className="w-fit cursor-pointer rounded-control py-1 text-sm font-medium text-club-700 focus-visible:outline-2 focus-visible:outline-club-600">
          {savedNote ? "Edit your note" : "Add a note (optional)"}
        </summary>
        <label className="sr-only" htmlFor={`note-${fixtureId}`}>Optional note</label>
        <textarea
          className="mt-1 min-h-16 w-full resize-y rounded-control squircle border border-control bg-surface px-3 py-2 text-sm focus:border-club-600 focus:outline-2 focus:outline-club-200"
          id={`note-${fixtureId}`}
          maxLength={140}
          name="note"
          placeholder="Add a short note for the captains"
          defaultValue={savedNote}
        />
        <p className="text-xs text-muted">Tap your answer to save the note.</p>
      </details>
    </form>
  );
}