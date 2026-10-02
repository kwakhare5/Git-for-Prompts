import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
import { defineConfig } from 'drizzle-kit';

const databaseUrl =
  process.env.DATABASE_URL_UNPOOLED ||
  process.env.DATABASE_URL ||
  'postgres://postgres:password@localhost:5432/git_for_prompts_test';

if (!process.env.DATABASE_URL_UNPOOLED && databaseUrl.includes('-pooler')) {
  throw new Error('DATABASE_URL_UNPOOLED is required when DATABASE_URL is a Neon pooled URL.');
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './src/db/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: databaseUrl,
  },
  verbose: true,
  strict: false,
});
