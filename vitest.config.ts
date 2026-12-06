import { defineConfig } from 'vitest/config';
import path from 'path';

const localDatabaseUrl = 'postgresql://postgres:postgres@localhost:5432/git_for_prompts';
const databaseUrl = process.env.CI
  ? process.env.DATABASE_URL || localDatabaseUrl
  : process.env.TEST_DATABASE_URL || localDatabaseUrl;

// Tests must never inherit the hosted Neon URL from .env.local.
const databaseHost = new URL(databaseUrl).hostname.replace(/^\[|\]$/g, '');
if (!['localhost', '127.0.0.1', '::1'].includes(databaseHost)) {
  throw new Error(
    `Refusing to run tests against non-local database host "${databaseHost}". Set TEST_DATABASE_URL to local PostgreSQL.`
  );
}

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    fileParallelism: false,
    maxConcurrency: 1,
    sequence: {
      concurrent: false,
    },
    env: {
      DATABASE_URL: databaseUrl,
      OPENROUTER_API_KEY: 'test-mock-openrouter-key',
      GROQ_API_KEY: 'test-mock-groq-key',
    },
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'packages/**/*.test.ts'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
