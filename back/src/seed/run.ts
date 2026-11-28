import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';
import { Seeder } from './seeder';

/** `npm run seed`: puts an admin and the reference data into a local database. */
async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('The seed script is for local databases only.');
  }
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set.');
  }
  const email = process.env.SEED_ADMIN_EMAIL ?? 'admin@withu.test';
  const password = process.env.SEED_ADMIN_PASSWORD ?? 'Admin@12345';

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
  try {
    await new Seeder(prisma).run({ email, password });
    console.log(`Seeded. Admin login: ${email} / ${password}`);
  } finally {
    await prisma.$disconnect();
  }
}

void main();
