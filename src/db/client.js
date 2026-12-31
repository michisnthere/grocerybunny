import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema/index.js';

const { Pool } = pg;

/**
 * Create a Drizzle database handle backed by node-postgres (`pg`).
 *
 * `pg.Pool` works with Neon's pooled connection string and supports
 * interactive transactions (`db.transaction(async (tx) => ...)`), which the
 * Better Auth adapter and collection/generation workflows require. Neon's
 * pooled endpoint runs in transaction mode, so avoid session-level features
 * (advisory locks that outlive a transaction, temporary tables, etc.).
 */
export function createDb({
  connectionString = process.env.DATABASE_URL,
  max = 5,
  logger = false,
} = {}) {
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL is required (use the pooled Neon connection string at runtime).',
    );
  }
  const pool = new Pool({
    connectionString,
    max,
  });
  const db = drizzle(pool, { schema, logger });
  return { db, pool };
}

/**
 * Create a Drizzle handle around an existing pool or client. Useful for tests
 * and for serverless environments that provide their own pool.
 */
export function createDbFromPool(pool, { logger = false } = {}) {
  return {
    db: drizzle(pool, { schema, logger }),
    pool,
  };
}

let cached = globalThis.__groceryBunnyDatabase;

/**
 * Process-wide lazy database handle. Reusing the pool across warm Vercel
 * invocations avoids exhausting Neon connections.
 */
export function getDb() {
  if (!cached) {
    cached = createDb();
    globalThis.__groceryBunnyDatabase = cached;
  }
  return cached.db;
}

export function getPool() {
  if (!cached) {
    getDb();
  }
  return cached.pool;
}

export async function closeDb() {
  if (cached) {
    const { pool } = cached;
    cached = undefined;
    globalThis.__groceryBunnyDatabase = undefined;
    await pool.end();
  }
}
