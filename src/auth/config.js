import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { username } from 'better-auth/plugins/username';
import { authTables } from '../db/schema/auth.js';
import { registrationContext } from './registration-context.js';

/**
 * Create the Better Auth server instance.
 *
 * - UUID primary keys via `advanced.database.generateId: "uuid"`.
 * - Username plugin for username sign-in; Better Auth still requires a unique
 *   `user.email`. All registrations must go through `registerUser()`, which
 *   pre-generates the UUID and the `.invalid` placeholder when no real email
 *   was supplied. The create hook below fails closed for direct sign-ups that
 *   bypass that wrapper.
 * - Email verification/delivery is intentionally not configured in this
 *   milestone.
 * - The user_profiles row is created atomically by an AFTER INSERT trigger
 *   on `user` (see migration 0007). Better Auth's create.after hooks are
 *   queued until after commit, so they are intentionally not used for this.
 */
export function createAuth(
  db,
  {
    secret = process.env.BETTER_AUTH_SECRET,
    baseURL = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000',
    trustedOrigins,
    logger,
  } = {},
) {
  if (!secret) {
    throw new Error(
      'BETTER_AUTH_SECRET is required to create the Better Auth instance.',
    );
  }

  return betterAuth({
    secret,
    baseURL,
    logger,
    trustedOrigins: trustedOrigins ?? [baseURL],
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: authTables,
      // Better Auth wraps sign-up in runWithTransaction(). Enabling the
      // adapter transaction makes user, credential account, session, and the
      // profile row created by the user-insert trigger commit/roll back as one
      // database transaction.
      transaction: true,
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      // No verification email delivery in this milestone.
      requireEmailVerification: false,
      autoSignIn: true,
    },
    plugins: [
      username({
        minUsernameLength: 3,
        maxUsernameLength: 30,
      }),
    ],
    advanced: {
      database: {
        generateId: 'uuid',
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (userData) => {
            const registration = registrationContext.getStore();
            if (!registration) {
              throw new APIError('FORBIDDEN', {
                message:
                  'Registration must use registerUser() so UUID and placeholder-email rules are applied.',
              });
            }
            return {
              data: {
                ...userData,
                id: registration.userId,
                email: registration.email,
              },
            };
          },
        },
      },
    },
  });
}
