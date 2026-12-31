import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  integer,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { timestamps } from './helpers.js';

export const retailers = pgTable(
  'retailers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    timezone: text('timezone').notNull().default('America/Chicago'),
    websiteUrl: text('website_url'),
    monogram: text('monogram'),
    isActive: boolean('is_active').notNull().default(true),
    catalogFreshForMinutes: integer('catalog_fresh_for_minutes')
      .notNull()
      .default(1440),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('retailers_slug_unique').on(t.slug),
    check('retailers_slug_not_blank', sql`length(trim(${t.slug})) > 0`),
    check('retailers_name_not_blank', sql`length(trim(${t.name})) > 0`),
    check(
      'retailers_freshness_positive',
      sql`${t.catalogFreshForMinutes} > 0`,
    ),
  ],
);

export const categories = pgTable(
  'categories',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('categories_slug_unique').on(t.slug),
    check('categories_slug_not_blank', sql`length(trim(${t.slug})) > 0`),
    check('categories_name_not_blank', sql`length(trim(${t.name})) > 0`),
  ],
);

export const RETAILER_SEED = [
  {
    slug: 'marianos',
    name: "Mariano's",
    monogram: 'M',
    timezone: 'America/Chicago',
  },
  {
    slug: 'garden-fresh',
    name: 'Garden Fresh',
    monogram: 'GF',
    timezone: 'America/Chicago',
  },
  {
    slug: 'walmart',
    name: 'Walmart',
    monogram: 'W',
    timezone: 'America/Chicago',
  },
  {
    slug: 'target',
    name: 'Target',
    monogram: 'T',
    timezone: 'America/Chicago',
  },
];

export const CATEGORY_SEED = [
  { slug: 'produce', name: 'Produce', sortOrder: 10 },
  { slug: 'dairy', name: 'Dairy & Eggs', sortOrder: 20 },
  { slug: 'meat', name: 'Meat & Poultry', sortOrder: 30 },
  { slug: 'seafood', name: 'Seafood', sortOrder: 40 },
  { slug: 'bakery', name: 'Bakery', sortOrder: 50 },
  { slug: 'pantry', name: 'Pantry', sortOrder: 60 },
  { slug: 'frozen', name: 'Frozen', sortOrder: 70 },
  { slug: 'beverages', name: 'Beverages', sortOrder: 80 },
  { slug: 'snacks', name: 'Snacks', sortOrder: 90 },
  { slug: 'holiday', name: 'Seasonal & Holiday', sortOrder: 100 },
];
