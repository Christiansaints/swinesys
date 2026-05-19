import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');
  
  // Create admin user
  const hashedPassword = await bcrypt.hash('admin123', 10);
  const admin = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      full_name: 'System Administrator',
      email: 'admin@swinesys.com',
      username: 'admin',
      password_hash: hashedPassword,
      role: 'ADMIN',
    },
  });
  console.log('Admin user created:', admin.username);

  // Create some breeding stock
  const pig1 = await prisma.breedingStock.upsert({
    where: { pig_id: 'SOW-101' },
    update: {},
    create: {
      pig_id: 'SOW-101',
      tag_number: 'T-8921',
      breed: 'Yorkshire',
      gender: 'SOW',
      birth_date: new Date('2024-03-15'),
      age: 26,
      weight: 185.5,
      breeding_status: 'Pregnant',
      vaccination_status: 'Up to date',
      farm_section: 'Gestation A',
      notes: 'Good mothering ability'
    }
  });

  const pig2 = await prisma.breedingStock.upsert({
    where: { pig_id: 'BOAR-02' },
    update: {},
    create: {
      pig_id: 'BOAR-02',
      tag_number: 'T-7741',
      breed: 'Duroc',
      gender: 'BOAR',
      birth_date: new Date('2024-05-20'),
      age: 24,
      weight: 245.0,
      breeding_status: 'Active',
      vaccination_status: 'Up to date',
      farm_section: 'Boar Pen 1',
    }
  });

  console.log('Breeding stock seeded.');

  // Mating record
  await prisma.matingRecord.create({
    data: {
      sow_id: pig1.id,
      boar_id: pig2.id,
      heat_date: new Date('2026-02-10'),
      mating_date: new Date('2026-02-12'),
      technician: 'Tech Allen',
      expected_farrow_date: new Date('2026-06-07'),
      pregnancy_status: 'Confirmed',
    }
  });

  // Farrow Record
  await prisma.farrowRecord.create({
    data: {
      sow_id: pig1.id,
      farrow_date: new Date('2026-06-05'),
      total_born: 12,
      born_alive: 10,
      stillborn: 2,
      weak_piglets: 1,
      male_piglets: 5,
      female_piglets: 5,
      complications: 'None',
      staff_id: admin.id
    }
  });

  // Weaning Record
  await prisma.weaningRecord.create({
    data: {
      sow_id: pig1.id,
      batch_number: 'BATCH-001',
      weaning_date: new Date('2026-07-05'),
      piglets_weaned: 9,
      average_weight: 7.2,
      mortality: 1,
      transfer_pen: 'Weaner Pen A'
    }
  });

  // Health Record
  await prisma.healthRecord.create({
    data: {
      pig_id: pig1.id,
      illness: 'Mastitis',
      symptoms: 'Swollen udder',
      diagnosis: 'Mild Mastitis',
      medication: 'Amoxicillin',
      dosage: '10ml',
      veterinarian: 'Dr. Santos',
      treatment_date: new Date('2026-06-10'),
      recovery_status: 'Recovered'
    }
  });

  // Sales
  await prisma.salesRecord.create({
    data: {
      buyer_name: 'Juan Dela Cruz',
      pig_id: 'GRP-B3',
      category: 'Market Hog',
      quantity: 5,
      weight: 112.5,
      price_per_kg: 185,
      total_amount: 20812.50,
      payment_status: 'Paid',
      sale_date: new Date('2026-05-16'),
      delivery_status: 'Delivered'
    }
  });

  // Financials
  await prisma.financialRecord.create({
    data: {
      transaction_type: 'Income',
      category: 'Pig Sales',
      description: 'Sale of 5 market hogs',
      amount: 20812.50,
      payment_method: 'Cash',
      transaction_date: new Date('2026-05-16'),
      staff_id: admin.id,
      receipt_status: 'Issued'
    }
  });
  
  console.log('Seeding complete!');
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
