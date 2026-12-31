import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { eq } from 'drizzle-orm';
import { createAuth } from '../src/auth/config.js';
import {
  isUuid,
  placeholderEmailForUser,
  publicContactEmail,
} from '../src/auth/optional-email.js';
import { registerUser } from '../src/auth/register.js';
import { account, session, user, userProfiles } from '../src/db/schema/index.js';
import { createTestDb, insertTestUser } from '../test-support/test-db.js';

let ctx;
let auth;

before(async () => {
  ctx = await createTestDb();
  auth = createAuth(ctx.db, {
    secret: 'test-secret-0123456789abcdef0123456789abcdef',
    baseURL: 'http://localhost:3000',
  });
});

after(async () => {
  await ctx.close();
});

test('registration without a real email uses the UUID placeholder and a null contact email', async () => {
  const result = await registerUser(auth, ctx.db, {
    username: 'pantry_pete',
    password: 'correct-horse-battery',
  });

  assert.ok(isUuid(result.user.id));
  assert.equal(result.user.username, 'pantry_pete');
  assert.equal(result.user.email, placeholderEmailForUser(result.user.id));
  assert.equal(result.user.email, `user-${result.user.id}@users.grocerybunny.invalid`);
  assert.equal(result.user.emailVerified, false);

  assert.equal(result.profile.userId, result.user.id);
  assert.equal(result.profile.contactEmail, null);
  assert.equal(result.profile.timezone, 'America/Chicago');
  assert.equal(result.profile.currency, 'USD');
  assert.equal(publicContactEmail(result.user.email, result.profile.contactEmail), null);

  const [credential] = await ctx.db
    .select()
    .from(account)
    .where(eq(account.userId, result.user.id));
  assert.equal(credential.providerId, 'credential');
  assert.equal(credential.accountId, result.user.id);
  assert.ok(credential.password);
  assert.notEqual(credential.password, 'correct-horse-battery');

  const sessions = await ctx.db
    .select()
    .from(session)
    .where(eq(session.userId, result.user.id));
  assert.equal(sessions.length, 1);

  const signIn = await auth.api.signInUsername({
    body: { username: 'pantry_pete', password: 'correct-horse-battery' },
  });
  assert.equal(signIn.user.id, result.user.id);
  assert.ok(signIn.token);

  await assert.rejects(
    auth.api.signInUsername({
      body: { username: 'pantry_pete', password: 'wrong-password' },
    }),
  );
});

test('registration with a real email normalizes it and keeps it separate from auth email', async () => {
  const result = await registerUser(auth, ctx.db, {
    username: 'carrot_carol',
    password: 'another-good-password',
    email: '  Carol.Carrot@Example.COM  ',
    displayName: 'Carol C.',
  });

  assert.equal(result.user.email, 'carol.carrot@example.com');
  assert.equal(result.user.name, 'Carol C.');
  assert.equal(result.profile.contactEmail, 'carol.carrot@example.com');
  assert.equal(
    publicContactEmail(result.user.email, result.profile.contactEmail),
    'carol.carrot@example.com',
  );

  const signIn = await auth.api.signInUsername({
    body: { username: 'carrot_carol', password: 'another-good-password' },
  });
  assert.equal(signIn.user.id, result.user.id);
});

test('username registration is case-normalized and duplicate usernames or emails are rejected', async () => {
  const beforeCount = (await ctx.db.select().from(user)).length;

  await assert.rejects(
    registerUser(auth, ctx.db, {
      username: 'PANTRY_PETE',
      password: 'a-valid-password',
    }),
  );
  await assert.rejects(
    registerUser(auth, ctx.db, {
      username: 'another_username',
      password: 'a-valid-password',
      email: 'CAROL.CARROT@example.com',
    }),
  );

  const afterCount = (await ctx.db.select().from(user)).length;
  assert.equal(afterCount, beforeCount, 'failed signups must not leave user rows');
  const profiles = await ctx.db.select().from(userProfiles);
  assert.equal(profiles.length, beforeCount, 'failed signups must not leave orphan profiles');
});

test('placeholder addresses cannot be supplied as contact email or stored in user_profiles', async () => {
  const fakePlaceholder = placeholderEmailForUser(
    '11111111-1111-4111-8111-111111111111',
  );
  const beforeCount = (await ctx.db.select().from(user)).length;
  await assert.rejects(
    registerUser(auth, ctx.db, {
      username: 'placeholder_pat',
      password: 'a-valid-password',
      email: fakePlaceholder,
    }),
    /Placeholder addresses cannot be used as contact email/,
  );
  await assert.rejects(
    registerUser(auth, ctx.db, {
      username: 'placeholder_domain_pat',
      password: 'a-valid-password',
      email: '  arbitrary.local@USERS.GROCERYBUNNY.INVALID ',
    }),
    /Placeholder addresses cannot be used as contact email/,
  );
  for (const [index, email] of [
    'x@users.grocerybunny.invalid.',
    'x@USERS.GROCERYBUNNY.INVALID.',
    '  x@USERS.GROCERYBUNNY.INVALID.  ',
    'arbitrary.local+tag@users.grocerybunny.invalid.',
  ].entries()) {
    await assert.rejects(
      registerUser(auth, ctx.db, {
        username: `placeholder_dot_pat_${index}`,
        password: 'a-valid-password',
        email,
      }),
      /Placeholder addresses cannot be used as contact email/,
    );
  }
  assert.equal((await ctx.db.select().from(user)).length, beforeCount);

  // Also reject at the database layer for any direct profile update, even
  // when the owning user exists.
  await insertTestUser(ctx.db, {
    id: '11111111-1111-4111-8111-111111111111',
  });
  await assert.rejects(
    ctx.db
      .update(userProfiles)
      .set({ contactEmail: fakePlaceholder })
      .where(eq(userProfiles.userId, '11111111-1111-4111-8111-111111111111')),
  );
  await assert.rejects(
    ctx.db
      .update(userProfiles)
      .set({ contactEmail: 'anything@users.grocerybunny.invalid' })
      .where(eq(userProfiles.userId, '11111111-1111-4111-8111-111111111111')),
  );
  for (const email of [
    'x@users.grocerybunny.invalid.',
    'anything.else@users.grocerybunny.invalid.',
  ]) {
    await assert.rejects(
      ctx.db
        .update(userProfiles)
        .set({ contactEmail: email })
        .where(eq(userProfiles.userId, '11111111-1111-4111-8111-111111111111')),
    );
  }
  await ctx.db
    .update(userProfiles)
    .set({ contactEmail: 'legit.contact@example.com' })
    .where(eq(userProfiles.userId, '11111111-1111-4111-8111-111111111111'));
  const [updated] = await ctx.db
    .select()
    .from(userProfiles)
    .where(eq(userProfiles.userId, '11111111-1111-4111-8111-111111111111'));
  assert.equal(updated.contactEmail, 'legit.contact@example.com');
});

test('profile trigger treats trailing-dot placeholder emails as placeholder addresses', async () => {
  const ids = [
    '22222222-2222-4222-8222-222222222222',
    '33333333-3333-4333-8333-333333333333',
    '44444444-4444-4444-8444-444444444444',
  ];
  const emails = [
    'x@users.grocerybunny.invalid.',
    'arbitrary.local+tag@users.grocerybunny.invalid.',
    'real.person@example.com',
  ];
  for (const [index, id] of ids.entries()) {
    await ctx.db.insert(user).values({
      id,
      name: `dot_tester_${index}`,
      email: emails[index],
      username: `dot_tester_${index}`,
      emailVerified: false,
    });
  }
  const profiles = await ctx.db.select().from(userProfiles);
  const byUserId = new Map(profiles.map((profile) => [profile.userId, profile]));
  assert.equal(byUserId.get(ids[0]).contactEmail, null);
  assert.equal(byUserId.get(ids[1]).contactEmail, null);
  assert.equal(byUserId.get(ids[2]).contactEmail, 'real.person@example.com');

  const uppercaseId = '55555555-5555-4555-8555-555555555555';
  await assert.rejects(
    ctx.db.insert(user).values({
      id: uppercaseId,
      name: 'dot_uppercase',
      email: 'X@USERS.GROCERYBUNNY.INVALID.',
      username: 'dot_uppercase',
      emailVerified: false,
    }),
  );
  const [missing] = (await ctx.db.select().from(userProfiles)).filter(
    (profile) => profile.userId === uppercaseId,
  );
  assert.equal(missing, undefined);
});

async function registrationRowCounts() {
  return {
    users: (await ctx.db.select().from(user)).length,
    accounts: (await ctx.db.select().from(account)).length,
    sessions: (await ctx.db.select().from(session)).length,
    profiles: (await ctx.db.select().from(userProfiles)).length,
  };
}

async function installInsertFailureTrigger(tableName) {
  const suffix = tableName.replace(/[^a-z0-9]/gi, '_');
  const functionName = `test_fail_${suffix}_insert`;
  const triggerName = `test_fail_${suffix}_insert_trigger`;
  await ctx.client.exec(`
    CREATE OR REPLACE FUNCTION "${functionName}"() RETURNS trigger AS $$
    BEGIN
      RAISE EXCEPTION 'forced ${tableName} insert failure';
    END;
    $$ LANGUAGE plpgsql;
    CREATE TRIGGER "${triggerName}"
    BEFORE INSERT ON "${tableName}"
    FOR EACH ROW
    EXECUTE FUNCTION "${functionName}"();
  `);
  return { functionName, triggerName };
}

async function removeInsertFailureTrigger(tableName, { functionName, triggerName }) {
  await ctx.client.exec(`
    DROP TRIGGER IF EXISTS "${triggerName}" ON "${tableName}";
    DROP FUNCTION IF EXISTS "${functionName}"();
  `);
}

test('failed registration rolls back user, account, session, and profile writes', async (t) => {
  for (const tableName of ['account', 'session', 'user_profiles']) {
    await t.test(`failure during ${tableName} insert`, async () => {
      const before = await registrationRowCounts();
      const username = `rollback_${tableName}`;
      const trigger = await installInsertFailureTrigger(tableName);

      try {
        await assert.rejects(
          registerUser(auth, ctx.db, {
            username,
            password: 'a-valid-password',
          }),
        );
      } finally {
        await removeInsertFailureTrigger(tableName, trigger);
      }

      const after = await registrationRowCounts();
      assert.deepEqual(
        after,
        before,
        `failed ${tableName} insert must not leave partial registration rows`,
      );
    });
  }
});

test('direct Better Auth sign-up bypassing registerUser fails closed', async () => {
  const beforeCount = (await ctx.db.select().from(user)).length;
  await assert.rejects(
    auth.api.signUpEmail({
      body: {
        email: 'bypass@example.com',
        password: 'a-valid-password',
        name: 'Bypass User',
        username: 'bypass_user',
      },
    }),
  );
  const afterCount = (await ctx.db.select().from(user)).length;
  assert.equal(afterCount, beforeCount);
});

test('invalid registration input is rejected before creating users', async () => {
  await assert.rejects(
    registerUser(auth, ctx.db, { username: 'ab', password: 'a-valid-password' }),
    /between 3 and 30/,
  );
  await assert.rejects(
    registerUser(auth, ctx.db, {
      username: 'bad name!',
      password: 'a-valid-password',
    }),
    /may only contain/,
  );
  await assert.rejects(
    registerUser(auth, ctx.db, {
      username: 'bad_email_user',
      password: 'a-valid-password',
      email: 'not-an-email',
    }),
    /Invalid email/,
  );
});
