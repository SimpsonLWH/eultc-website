export const SQUADS = ["male", "female"] as const;
export type Squad = (typeof SQUADS)[number];

export const SQUAD_LABELS: Record<Squad, string> = {
  male: "Men’s",
  female: "Women’s",
};

export function isSquad(value: unknown): value is Squad {
  return value === "male" || value === "female";
}
