import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  // Folder: every *.prisma file inside is part of the schema.
  schema: 'prisma/schema',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // process.env (not env()) so `prisma generate` works without a database URL.
    url: process.env.DATABASE_URL,
  },
});
