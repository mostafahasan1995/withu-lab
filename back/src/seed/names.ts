import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';
import { Seeder } from './seeder';

/**
 * `npm run seed:names` (or `node dist/seed/names.js` in the API image): writes the Arabic names
 * of the lookups that exist (stay types, unit types, rooms, amenities, hosting types, entry
 * methods) and the English names of the known cities. It creates no admin and no rows and may
 * run again at any time, so it is safe on the shared test server.
 */
async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set.');
  }
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
  try {
    await new Seeder(prisma).runNames();
    console.log('Lookup names written.');
  } finally {
    await prisma.$disconnect();
  }
}

void main();
