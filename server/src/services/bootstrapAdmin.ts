import bcrypt from 'bcryptjs';
import prisma from '../config/db';

export async function bootstrapAdmin() {
  await prisma.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(643567120)`;
    if (await tx.user.findFirst({ select: { id: true } })) return;

    const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim();
    const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !password || password.length < 12 || Buffer.byteLength(password) > 72) {
      throw new Error('An empty production database requires BOOTSTRAP_ADMIN_EMAIL and a password of 12 or more characters and at most 72 bytes.');
    }
    await tx.user.create({
      data: {
        username: 'admin', full_name: 'System Administrator', email,
        password_hash: await bcrypt.hash(password, 10), role: 'ADMIN',
      },
    });
  });
}
