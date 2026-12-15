const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function resetAdmin() {
  const hash = await bcrypt.hash('admin123', 10);

  // Try to update existing admin user first
  const updated = await prisma.user.updateMany({
    where: { username: 'admin' },
    data: {
      password_hash: hash,
      role: 'ADMIN',
      account_status: 'ACTIVE',
    },
  });

  if (updated.count > 0) {
    console.log('✅ Admin password updated successfully!');
    console.log('   Username: admin');
    console.log('   Password: admin123');
  } else {
    // No admin exists — create one
    const admin = await prisma.user.create({
      data: {
        full_name: 'System Administrator',
        email: 'admin@swinesys.com',
        username: 'admin',
        password_hash: hash,
        role: 'ADMIN',
        account_status: 'ACTIVE',
      },
    });
    console.log('✅ Admin user created successfully!');
    console.log('   Username: admin');
    console.log('   Password: admin123');
    console.log('   ID:', admin.id);
  }

  await prisma.$disconnect();
}

resetAdmin().catch((e) => {
  console.error('❌ Error:', e.message);
  prisma.$disconnect();
  process.exit(1);
});
