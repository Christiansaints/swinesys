import { isFemalePig, isMalePig } from "./pigGender";

export type BreedingStockRow = {
  gender?: string | null;
  breeding_status?: string | null;
};

export function isSowPig(gender?: string | null): boolean {
  const g = (gender ?? "").trim().toUpperCase();
  return g === "SOW" || g === "FEMALE" || g === "F";
}

export function isGiltPig(pig: BreedingStockRow): boolean {
  const g = (pig.gender ?? "").trim().toUpperCase();
  if (g === "GILT") return true;
  return /gilt/i.test(pig.breeding_status ?? "");
}

export function isPregnantPig(pig: BreedingStockRow): boolean {
  return /pregnant/i.test(pig.breeding_status ?? "");
}

export function computeBreedingStockStats(pigs: BreedingStockRow[]) {
  const totalSows = pigs.filter((p) => isSowPig(p.gender) && !isGiltPig(p)).length;
  const totalBoars = pigs.filter((p) => isMalePig(p.gender)).length;
  const pregnantSows = pigs.filter((p) => isFemalePig(p.gender) && isPregnantPig(p)).length;
  const replacementGilts = pigs.filter((p) => isGiltPig(p)).length;

  return { totalSows, totalBoars, pregnantSows, replacementGilts };
}

export function partitionBreedingStockByCategory<T extends BreedingStockRow>(pigs: T[]) {
  const gilts = pigs.filter((p) => isGiltPig(p));
  const boars = pigs.filter((p) => isMalePig(p.gender) && !isGiltPig(p));
  const sows = pigs.filter(
    (p) => !isGiltPig(p) && !isMalePig(p.gender) && (isSowPig(p.gender) || isFemalePig(p.gender))
  );
  const other = pigs.filter(
    (p) => !isGiltPig(p) && !isMalePig(p.gender) && !isSowPig(p.gender) && !isFemalePig(p.gender)
  );

  return { sows, gilts, boars, other };
}
