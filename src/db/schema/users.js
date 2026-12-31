import { sql } from 'drizzle-orm';
import {
  boolean,
  char,
  check,
  index,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth.js';
import { categories, retailers } from './reference.js';
import { timestamps, timestampTz } from './helpers.js';

export const userProfiles = pgTable(
  'user_profiles',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    // Real, user-supplied contact email only. Never a placeholder address.
    contactEmail: text('contact_email'),
    contactEmailVerifiedAt: timestampTz('contact_email_verified_at'),
    timezone: text('timezone').notNull().default('America/Chicago'),
    currency: char('currency', { length: 3 }).notNull().default('USD'),
    unitPref: text('unit_pref').notNull().default('lb'),
    theme: text('theme').notNull().default('garden'),
    highlightLowest: boolean('highlight_lowest').notNull().default(true),
    showUnitPrice: boolean('show_unit_price').notNull().default(true),
    showSavings: boolean('show_savings').notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('user_profiles_contact_email_unique')
      .on(t.contactEmail)
      .where(sql`${t.contactEmail} IS NOT NULL`),
    check(
      'user_profiles_contact_email_normalized',
      sql`${t.contactEmail} IS NULL OR (
        ${t.contactEmail} = lower(${t.contactEmail})
        AND ${t.contactEmail} <> ''
        AND rtrim(split_part(${t.contactEmail}, '@', 2), '.') <> 'users.grocerybunny.invalid'
        AND ${t.contactEmail} ~ '^[^@[:space:]]+@[^@[:space:]]+\\.[^@[:space:]]+$'
      )`,
    ),
    check(
      'user_profiles_unit_pref_valid',
      sql`${t.unitPref} IN ('lb', 'oz', 'g', 'kg')`,
    ),
    check(
      'user_profiles_theme_valid',
      sql`${t.theme} IN ('garden', 'butter', 'blush')`,
    ),
    check(
      'user_profiles_currency_valid',
      sql`${t.currency} ~ '^[A-Z]{3}$'`,
    ),
  ],
);

export const userSelectedRetailers = pgTable(
  'user_selected_retailers',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    retailerId: uuid('retailer_id')
      .notNull()
      .references(() => retailers.id, { onDelete: 'cascade' }),
    createdAt: timestampTz('created_at').notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.retailerId] }),
    index('user_selected_retailers_retailer_id_idx').on(t.retailerId),
  ],
);

export const userSelectedCategories = pgTable(
  'user_selected_categories',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
    createdAt: timestampTz('created_at').notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.categoryId] }),
    index('user_selected_categories_category_id_idx').on(t.categoryId),
  ],
);
