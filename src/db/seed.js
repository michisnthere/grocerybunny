import { categories, CATEGORY_SEED, retailers, RETAILER_SEED } from './schema/reference.js';

/**
 * Idempotently seed the four initial retailers and the initial category list.
 * Safe to run repeatedly; existing rows are left untouched.
 */
export async function seedReferenceData(db) {
  const insertedRetailers = await db
    .insert(retailers)
    .values(RETAILER_SEED)
    .onConflictDoNothing({ target: retailers.slug })
    .returning({ id: retailers.id, slug: retailers.slug });

  const insertedCategories = await db
    .insert(categories)
    .values(CATEGORY_SEED)
    .onConflictDoNothing({ target: categories.slug })
    .returning({ id: categories.id, slug: categories.slug });

  return {
    retailersInserted: insertedRetailers.length,
    categoriesInserted: insertedCategories.length,
  };
}
