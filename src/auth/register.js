import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { userProfiles } from '../db/schema/index.js';
import {
  normalizeContactEmail,
  placeholderEmailForUser,
} from './optional-email.js';
import { registrationContext } from './registration-context.js';

const USERNAME_RE = /^[a-zA-Z0-9_.]+$/;

function validateUsernameInput(rawUsername) {
  if (typeof rawUsername !== 'string') {
    throw new TypeError('Username is required.');
  }
  const username = rawUsername.trim();
  if (username.length < 3 || username.length > 30) {
    throw new TypeError('Username must be between 3 and 30 characters.');
  }
  if (!USERNAME_RE.test(username)) {
    throw new TypeError(
      'Username may only contain letters, numbers, underscores, and periods.',
    );
  }
  return username;
}

/**
 * Register a user with username + password and an optional real email.
 *
 * The user UUID is generated first. If no real email is supplied, the
 * Better Auth `user.email` value is derived from that same UUID:
 *   user-{userUUID}@users.grocerybunny.invalid
 *
 * The real optional email is normalized and stored only in
 * `user_profiles.contact_email`; placeholder addresses never appear there.
 */
export async function registerUser(
  auth,
  db,
  { username: rawUsername, password, displayName, email } = {},
) {
  const username = validateUsernameInput(rawUsername);
  if (typeof password !== 'string') {
    throw new TypeError('Password is required.');
  }

  const userId = randomUUID();
  let contactEmail = null;
  if (email !== undefined && email !== null && email !== '') {
    contactEmail = normalizeContactEmail(email);
  }

  const authEmail = contactEmail ?? placeholderEmailForUser(userId);
  const name =
    (typeof displayName === 'string' && displayName.trim()) || username;

  const result = await registrationContext.run(
    { userId, email: authEmail },
    () =>
      auth.api.signUpEmail({
        body: {
          email: authEmail,
          password,
          name,
          username,
        },
      }),
  );

  // The user_profiles row is inserted by the database trigger on `user`
  // within Better Auth's sign-up transaction. Read it back only after that
  // transaction commits; there is no compensating delete path.
  const [profile] = await db
    .select()
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId));
  if (!profile) {
    throw new Error(
      `Registration succeeded for ${userId} without creating its user_profiles row.`,
    );
  }

  return {
    user: result.user,
    token: result.token ?? null,
    profile,
  };
}
