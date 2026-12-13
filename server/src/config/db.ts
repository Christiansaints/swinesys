import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const databaseUrl = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : undefined;
if (databaseUrl && process.env.NODE_ENV === 'production' && !databaseUrl.searchParams.has('connection_limit')) {
  databaseUrl.searchParams.set('connection_limit', '3');
}
const prisma = new PrismaClient(databaseUrl ? { datasourceUrl: databaseUrl.toString() } : undefined);

export default prisma;
