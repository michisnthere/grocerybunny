import { createDb } from '../src/db/client.js';
import { seedReferenceData } from '../src/db/seed.js';

const connectionString =
  process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL;

if (!connectionString) {
  console.error(
    'DATABASE_URL_DIRECT (preferred) or DATABASE_URL must be set to seed reference data.',
  );
  process.exit(1);
}

const { db, pool } = createDb({ connectionString, max: 1 });

try {
  const result = await seedReferenceData(db);
  console.log(
    `Seed complete: ${result.retailersInserted} retailers, ${result.categoriesInserted} categories inserted.`,
  );
} catch (error) {
  console.error('Seed failed:', error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
