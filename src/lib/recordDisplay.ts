/** Human-readable pig label from API record (with or without joined `pig`). */
export function pigDisplayLabel(record: {
  pig_id?: string;
  pig?: { pig_id?: string; tag_number?: string | null };
}): string {
  return record.pig?.pig_id ?? record.pig_id ?? "—";
}

export function matingSowLabel(record: {
  sow_id?: string;
  sow?: { pig_id?: string };
}): string {
  return record.sow?.pig_id ?? record.sow_id ?? "—";
}

export function matingBoarLabel(record: {
  boar_id?: string;
  boar?: { pig_id?: string };
}): string {
  return record.boar?.pig_id ?? record.boar_id ?? "—";
}
