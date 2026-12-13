import prisma from '../config/db';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Resolve breeding stock primary key from UUID or display pig_id (e.g. SOW-101). */
export async function resolveBreedingStockId(pigIdOrUuid: string): Promise<string> {
  const value = pigIdOrUuid?.trim();
  if (!value) {
    throw new Error('Pig is required');
  }

  if (UUID_RE.test(value)) {
    const byId = await prisma.breedingStock.findUnique({ where: { id: value } });
    if (byId) return byId.id;
  }

  const byPigId = await prisma.breedingStock.findUnique({ where: { pig_id: value } });
  if (byPigId) return byPigId.id;

  throw new Error(`Pig not found: ${value}`);
}
