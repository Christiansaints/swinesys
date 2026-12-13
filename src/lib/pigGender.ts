/** DB / form values: SOW, BOAR, GILT (and legacy Female/Male labels). */

export function isFemalePig(gender?: string | null): boolean {
  const g = (gender ?? "").trim().toUpperCase();
  return g === "SOW" || g === "GILT" || g === "FEMALE" || g === "F";
}

export function isMalePig(gender?: string | null): boolean {
  const g = (gender ?? "").trim().toUpperCase();
  return g === "BOAR" || g === "MALE" || g === "M";
}

export const PIG_GENDER_OPTIONS = [
  { value: "SOW", label: "Sow (female)" },
  { value: "GILT", label: "Gilt (young female)" },
  { value: "BOAR", label: "Boar (male)" },
] as const;
