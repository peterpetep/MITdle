import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './server/src/db/schema.ts',
  out: './server/drizzle',
  dbCredentials: { url: process.env.DATABASE_URL ?? 'postgres://mitdle:mitdle@localhost:5432/mitdle' },
  strict: true,
});
