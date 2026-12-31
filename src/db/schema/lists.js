import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  numeric,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth.js';
import { categories, retailers } from './reference.js';
import { canonicalProducts } from './catalog.js';
import { timestamps, timestampTz } from './helpers.js';

export const groceryLists = pgTable(
  'grocery_lists',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    isDefault: boolean('is_default').notNull().default(false),
    archivedAt: timestampTz('archived_at'),
    ...timestamps(),
  },
  (t) => [
    index('grocery_lists_user_archived_idx').on(t.userId, t.archivedAt),
    uniqueIndex('grocery_lists_one_default_per_user')
      .on(t.userId)
      .where(sql`${t.isDefault} = true`),
    check('grocery_lists_name_not_blank', sql`length(trim(${t.name})) > 0`),
  ],
);

export const groceryListItems = pgTable(
  'grocery_list_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    listId: uuid('list_id')
      .notNull()
      .references(() => groceryLists.id, { onDelete: 'cascade' }),
    canonicalProductId: uuid('canonical_product_id').references(
      () => canonicalProducts.id,
      { onDelete: 'set null' },
    ),
    preferredRetailerId: uuid('preferred_retailer_id').references(
      () => retailers.id,
      { onDelete: 'set null' },
    ),
    name: text('name').notNull(),
    normalizedName: text('normalized_name'),
    categoryId: uuid('category_id').references(() => categories.id, {
      onDelete: 'set null',
    }),
    quantity: numeric('quantity', { precision: 10, scale: 3 })
      .notNull()
      .default('1'),
    unit: text('unit'),
    checked: boolean('checked').notNull().default(false),
    notes: text('notes'),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps(),
  },
  (t) => [
    index('grocery_list_items_list_checked_idx').on(t.listId, t.checked),
    index('grocery_list_items_list_category_idx').on(t.listId, t.categoryId),
    index('grocery_list_items_canonical_idx').on(t.canonicalProductId),
    index('grocery_list_items_preferred_retailer_idx').on(
      t.preferredRetailerId,
    ),
    index('grocery_list_items_category_idx').on(t.categoryId),
    check(
      'grocery_list_items_name_not_blank',
      sql`length(trim(${t.name})) > 0`,
    ),
    check('grocery_list_items_quantity_positive', sql`${t.quantity} > 0`),
  ],
);
