import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/schema.ts',
  out: './migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'postgres://harbor:harbor@127.0.0.1:5433/harbor',
  },
  strict: true,
  verbose: true,
});
