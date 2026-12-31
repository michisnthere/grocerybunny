import { defineConfig } from 'drizzle-kit';

/**
 * Drizzle Kit configuration.
 *
 * `generate` diffs `src/db/schema` against the migration snapshots.
 * `migrate` (scripts/db-migrate.js) uses DATABASE_URL_DIRECT so migrations run
 * over a direct Neon connection rather than the pooled runtime endpoint.
 */
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema/index.js',
  out: process.env.DRIZZLE_OUT ?? './drizzle',
  dbCredentials: {
    url:
      process.env.DATABASE_URL_DIRECT ??
      process.env.DATABASE_URL ??
      'postgres://localhost:5432/grocerybunny',
  },
  strict: true,
  verbose: true,
});
