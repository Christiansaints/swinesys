import app from './app';
import { isProduction } from './config/auth';
import prisma from './config/db';
import { bootstrapAdmin } from './services/bootstrapAdmin';

async function start() {
  const port = Number(process.env.PORT ?? 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a TCP port number.');
  if (isProduction) await bootstrapAdmin();
  const server = app.listen(port, '0.0.0.0', () => console.log(`SwineSys is listening on port ${port}`));
  server.on('error', error => {
    console.error(error.message);
    process.exitCode = 1;
    void prisma.$disconnect();
  });
  function shutdown() {
    server.close(() => void prisma.$disconnect());
  }
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

void start().catch(async error => {
  console.error(error instanceof Error ? error.message : 'SwineSys startup failed.');
  process.exitCode = 1;
  await prisma.$disconnect();
});
