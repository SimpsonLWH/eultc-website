"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth";
import {
  createRankingPlayer,
  ensurePlayerRole,
  getUserRoleByEmail,
  listRankingAccounts,
  saveRankingPositions,
} from "@/lib/db";
import { RankingRosterChangedError } from "@/lib/db/rankings";
import {
  buildPositionUpdates,
  insertActivePlayer,
  moveActivePlayer,
  partitionRankingAccounts,
  reassignRankingPlayer,
  type RankingAccount,
} from "@/lib/rankings/ranking";
import { isSquad } from "@/lib/rankings/squad";
import {
  addPlayerValuesFromFormData,
  emptyAddPlayerValues,
  validateAddPlayer,
  type AddPlayerErrors,
  type AddPlayerValues,
} from "@/lib/rankings/validate";

export type RankingActionResult = {
  error?: string;
  message?: string;
} | null;

export type AddPlayerState = {
  error?: string;
  errors?: AddPlayerErrors;
  message?: string;
  values: AddPlayerValues;
} | null;

const RANKING_VIEWS = [
  "/rankings",
  "/availability",
  "/team-sheet",
  "/selection",
  "/",
  "/api/rankings",
];

function readText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function revalidateRankingViews() {
  for (const path of RANKING_VIEWS) {
    revalidatePath(path);
  }
}

function isDuplicateEmailError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000 &&
    "keyPattern" in error &&
    typeof error.keyPattern === "object" &&
    error.keyPattern !== null &&
    "email" in error.keyPattern
  );
}

function rosterSaveError(error: unknown, fallback: string): string {
  return error instanceof RankingRosterChangedError ? error.message : fallback;
}

// Move one active player and persist the complete resulting order.
export async function movePlayerAction(
  _previousState: RankingActionResult,
  formData: FormData
): Promise<RankingActionResult> {
  await requireAdmin();

  const playerId = readText(formData, "playerId");
  const direction = readText(formData, "direction");
  if (!playerId || (direction !== "up" && direction !== "down")) {
    return { error: "Choose a player and a direction." };
  }

  try {
    const accounts = await listRankingAccounts();
    const target = accounts.find((account) => account.id === playerId);
    if (!target || target.isAdmin || !target.isActive) {
      return { error: "That player is no longer in the active rankings." };
    }
    const partition = partitionRankingAccounts(
      accounts.filter((account) => account.squad === target.squad)
    );

    const nextActive = moveActivePlayer(
      partition.active,
      playerId,
      direction
    );
    const unchanged = nextActive.every(
      (account, index) => account.id === partition.active[index]?.id
    );
    if (unchanged) {
      return null;
    }

    await saveRankingPositions(
      [target.squad],
      buildPositionUpdates({
        active: nextActive,
        inactive: partition.inactive,
        admins: partition.admins,
      })
    );
  } catch (error) {
    console.error("Ranking move failed", error);
    return { error: rosterSaveError(error, "The ranking could not be saved. Please try again.") };
  }

  revalidateRankingViews();
  return { message: "Ranking saved." };
}

// Add a roster player at a chosen active position, or append them.
export async function addPlayerAction(
  _previousState: AddPlayerState,
  formData: FormData
): Promise<AddPlayerState> {
  await requireAdmin();

  const values = addPlayerValuesFromFormData(formData);

  try {
    const accounts = isSquad(values.squad) ? await listRankingAccounts(values.squad) : [];
    const partition = partitionRankingAccounts(accounts);
    const validation = validateAddPlayer(values, partition.active.length + 1);
    if (!validation.ok) {
      return { errors: validation.errors, values };
    }

    const { name, email, position, squad } = validation.value;
    if (accounts.some((account) => account.email === email)) {
      return {
        errors: { email: "A player with that email already exists." },
        values,
      };
    }
    if ((await getUserRoleByEmail(email))?.role === "admin") {
      return { errors: { email: "Captains cannot be added to the active rankings." }, values };
    }

    const highestPosition = accounts.reduce(
      (highest, account) => Math.max(highest, account.rankingPosition),
      0
    );
    const created = await createRankingPlayer({
      name,
      email,
      squad,
      rankingPosition: highestPosition + 1,
      isActive: true,
    });
    await ensurePlayerRole(email);

    const newAccount: RankingAccount = {
      id: String(created._id),
      name: created.name,
      email: created.email,
      squad,
      rankingPosition: created.rankingPosition,
      isActive: true,
      isAdmin: false,
    };
    const nextActive = insertActivePlayer(partition.active, newAccount, position);

    await saveRankingPositions(
      [squad],
      buildPositionUpdates({
        active: nextActive,
        inactive: partition.inactive,
        admins: partition.admins,
      })
    );
  } catch (error) {
    if (isDuplicateEmailError(error)) {
      return {
        errors: { email: "A player with that email already exists." },
        values,
      };
    }
    console.error("Ranking player creation failed", error);
    return {
      error: rosterSaveError(error, "The player could not be added. Please try again."),
      values,
    };
  }

  revalidateRankingViews();
  return {
    message: "Player added.",
    values: { ...emptyAddPlayerValues, squad: values.squad },
  };
}

// Deactivate or reactivate one roster player; admin accounts cannot be edited.
export async function setPlayerActiveAction(
  _previousState: RankingActionResult,
  formData: FormData
): Promise<RankingActionResult> {
  await requireAdmin();

  const playerId = readText(formData, "playerId");
  const activeValue = readText(formData, "isActive");
  if (!playerId || (activeValue !== "true" && activeValue !== "false")) {
    return { error: "Choose a valid player status." };
  }
  const shouldActivate = activeValue === "true";

  try {
    const accounts = await listRankingAccounts();
    const target = accounts.find((account) => account.id === playerId);
    if (!target || target.isAdmin) {
      return { error: "That player cannot be changed from this page." };
    }
    if (target.isActive === shouldActivate) {
      return null;
    }

    const partition = partitionRankingAccounts(
      accounts.filter((account) => account.squad === target.squad)
    );
    const changedTarget: RankingAccount = {
      ...target,
      isActive: shouldActivate,
    };
    const nextActive = shouldActivate
      ? [...partition.active, changedTarget]
      : partition.active.filter((account) => account.id !== playerId);
    const nextInactive = shouldActivate
      ? partition.inactive.filter((account) => account.id !== playerId)
      : [...partition.inactive, changedTarget];

    await saveRankingPositions(
      [target.squad],
      buildPositionUpdates({
        active: nextActive,
        inactive: nextInactive,
        admins: partition.admins,
      })
    );
  } catch (error) {
    console.error("Ranking status change failed", error);
    return { error: rosterSaveError(error, "The player status could not be saved. Please try again.") };
  }

  revalidateRankingViews();
  return {
    message: shouldActivate ? "Player reactivated." : "Player deactivated.",
  };
}

export async function reassignPlayerSquadAction(
  _previousState: RankingActionResult,
  formData: FormData
): Promise<RankingActionResult> {
  await requireAdmin();

  const playerId = readText(formData, "playerId");
  const squad = readText(formData, "squad");
  if (!playerId || !isSquad(squad)) {
    return { error: "Choose a player and a valid squad." };
  }

  try {
    const accounts = await listRankingAccounts();
    const player = accounts.find((account) => account.id === playerId);
    if (!player || player.isAdmin) {
      return { error: "That player cannot be changed from this page." };
    }
    const updates = reassignRankingPlayer(accounts, playerId, squad);
    if (!updates) {
      return null;
    }
    await saveRankingPositions([player.squad, squad], updates, { playerId, from: player.squad });
  } catch (error) {
    console.error("Ranking squad reassignment failed", error);
    return { error: rosterSaveError(error, "The player could not be moved. Please try again.") };
  }

  revalidateRankingViews();
  return { message: "Squad updated." };
}
