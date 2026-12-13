import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function run() {
  const stock = await prisma.breedingStock.findMany();
  const idToPigId = new Map();
  for (const s of stock) {
    idToPigId.set(s.id, s.pig_id);
  }

  const farrow = await prisma.farrowRecord.findMany();
  for (const f of farrow) {
    if (f.boar_id && idToPigId.has(f.boar_id)) {
      console.log(`Updating farrow ${f.id}: boar_id ${f.boar_id} -> ${idToPigId.get(f.boar_id)}`);
      await prisma.farrowRecord.update({
        where: { id: f.id },
        data: { boar_id: idToPigId.get(f.boar_id) }
      });
    }
  }

  const weaning = await prisma.weaningRecord.findMany();
  for (const w of weaning) {
    if (w.boar_id && idToPigId.has(w.boar_id)) {
      console.log(`Updating weaning ${w.id}: boar_id ${w.boar_id} -> ${idToPigId.get(w.boar_id)}`);
      await prisma.weaningRecord.update({
        where: { id: w.id },
        data: { boar_id: idToPigId.get(w.boar_id) }
      });
    }
  }

  console.log('Done');
}

run().catch(console.error).finally(() => prisma.$disconnect());
