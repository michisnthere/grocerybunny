import { timestamp } from 'drizzle-orm/pg-core';

/**
 * Shared `timestamptz` column factory. All instants are stored in UTC and
 * exposed to Node as `Date` objects.
 */
export function timestampTz(name) {
  return timestamp(name, { withTimezone: true, mode: 'date' });
}

/**
 * Standard created/updated audit columns for application tables.
 * `updated_at` is maintained by Drizzle on ORM updates; Better Auth manages
 * its own auth table timestamps.
 */
export function timestamps() {
  return {
    createdAt: timestampTz('created_at').notNull().defaultNow(),
    updatedAt: timestampTz('updated_at')
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  };
}
