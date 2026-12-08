"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAdmin } from "@/lib/auth";
import { createFixture, updateFixture } from "@/lib/db";
import { FixtureEditConflictError } from "@/lib/db/fixtures";
import type { Fixture } from "@/lib/db/models/fixture";
import { matchesHref } from "@/lib/matchweeks/url";
import {
  fixtureFormValuesFromFormData,
  validateFixtureForm,
  type FixtureFieldErrors,
  type FixtureFormValues,
} from "@/lib/fixtures/validate";

export type FixtureActionState =
  | { errors: FixtureFieldErrors; values: FixtureFormValues; error?: string }
  | null;

function fixtureSaveDestination({ status, date }: Pick<Fixture, "status" | "date">) {
  return status === "draft" || status === "cancelled" ? "/fixtures" : matchesHref(date);
}

export async function createFixtureAction(
  _previousState: FixtureActionState,
  formData: FormData
): Promise<FixtureActionState> {
  await requireAdmin();

  const values = fixtureFormValuesFromFormData(formData);
  const result = validateFixtureForm(values);
  if (!result.ok) {
    return { errors: result.errors, values };
  }

  const fixture = await createFixture(result.value);
  revalidatePath("/fixtures");
  revalidatePath("/matches");
  redirect(fixtureSaveDestination(fixture));
}

export async function updateFixtureAction(
  fixtureId: string,
  expectedRevision: number,
  _previousState: FixtureActionState,
  formData: FormData
): Promise<FixtureActionState> {
  await requireAdmin();

  const values = fixtureFormValuesFromFormData(formData);
  const result = validateFixtureForm(values);
  if (!result.ok) {
    return { errors: result.errors, values };
  }

  const fixture = await updateFixture(fixtureId, result.value, expectedRevision).catch((error: unknown) => {
    if (error instanceof FixtureEditConflictError) return error;
    throw error;
  });
  if (fixture instanceof FixtureEditConflictError) return { error: fixture.message, errors: {}, values };
  if (!fixture) {
    redirect("/fixtures");
  }

  revalidatePath("/");
  revalidatePath("/fixtures");
  revalidatePath("/matches");
  redirect(fixtureSaveDestination(fixture));
}
