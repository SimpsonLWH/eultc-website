import { normalizeEmail } from "../membership/policy";
import type { Squad } from "../rankings/squad";

export type CurrentUser = {
  id: string;
  email: string;
  name: string;
  playerId: string | null;
  squad: Squad | null;
  role: "player" | "admin" | null;
};

type SessionUser = {
  id: string;
  email: string;
  name?: string | null;
  role?: string | string[] | null;
};

type PlayerLink = {
  _id: { toString(): string };
  name?: string | null;
  squad?: Squad;
};

export function normalizeClubRole(
  role: SessionUser["role"]
): CurrentUser["role"] {
  const values = Array.isArray(role) ? role : role?.split(",") ?? [];
  if (values.includes("admin")) {
    return "admin";
  }
  if (values.includes("player") || values.includes("user")) {
    return "player";
  }
  return null;
}

export function projectCurrentUser(
  user: SessionUser,
  player: PlayerLink | null
): CurrentUser {
  return {
    id: user.id,
    email: normalizeEmail(user.email),
    name: user.name?.trim() || normalizeEmail(user.email),
    role: normalizeClubRole(user.role),
    playerId: player ? player._id.toString() : null,
    squad: player ? (player.squad ?? "male") : null,
  };
}

export function evaluateMemberAccess(
  user: CurrentUser,
  isPaid: boolean
):
  | { allowed: false; reason: "not_paid" }
  | { allowed: true; access: "paid" | "admin-bypass" } {
  if (user.role === "admin") {
    return { allowed: true, access: "admin-bypass" };
  }
  if (isPaid) {
    return { allowed: true, access: "paid" };
  }
  return { allowed: false, reason: "not_paid" };
}
