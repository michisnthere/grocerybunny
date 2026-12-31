import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '../src/db/schema/index.js';

/**
 * In-memory PostgreSQL (PGlite) with all reviewed migrations applied.
 * No live Neon database is contacted.
 */
export async function createTestDb() {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL('../drizzle', import.meta.url)),
  });
  return {
    client,
    db,
    close: async () => {
      await client.close();
    },
  };
}

export async function expectDbRejects(fn, pattern) {
  try {
    await fn();
  } catch (error) {
    const message = [
      error.message,
      error.cause?.message,
      error.cause?.constraint,
      error.cause?.code,
      error.cause?.detail,
    ]
      .filter(Boolean)
      .join(' ');
    if (pattern) {
      if (pattern instanceof RegExp) {
        if (!pattern.test(message)) {
          throw new Error(
            `Expected database error matching ${pattern}, got: ${message}`,
          );
        }
      } else if (!message.includes(pattern)) {
        throw new Error(
          `Expected database error containing "${pattern}", got: ${message}`,
        );
      }
    }
    return error;
  }
  throw new Error('Expected database operation to reject, but it succeeded.');
}

let counter = 0;

export async function insertTestUser(db, overrides = {}) {
  counter += 1;
  const id = overrides.id ?? randomUUID();
  const suffix = `${id.slice(0, 8)}_${counter}`;
  const username = overrides.username ?? `tester_${suffix}`;
  const email = overrides.email ?? `user-${id}@users.grocerybunny.invalid`;
  const [row] = await db
    .insert(schema.user)
    .values({
      id,
      name: overrides.name ?? username,
      email,
      username,
      emailVerified: false,
    })
    .returning();
  return row;
}

export async function getRetailer(db, slug) {
  const [row] = await db
    .select()
    .from(schema.retailers)
    .where(eq(schema.retailers.slug, slug));
  if (!row) throw new Error(`Retailer ${slug} not seeded`);
  return row;
}

export async function getCategory(db, slug) {
  const [row] = await db
    .select()
    .from(schema.categories)
    .where(eq(schema.categories.slug, slug));
  if (!row) throw new Error(`Category ${slug} not seeded`);
  return row;
}
