import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  PLACEHOLDER_EMAIL_DOMAIN,
  assertDeliverableEmail,
  isPlaceholderEmail,
  normalizeContactEmail,
  normalizeEmail,
  placeholderEmailForUser,
  publicContactEmail,
} from '../src/auth/optional-email.js';
import { createDb } from '../src/db/client.js';

test('placeholder email is deterministic and built from the user UUID', () => {
  const id = randomUUID();
  const expected = `user-${id}@users.grocerybunny.invalid`;
  assert.equal(placeholderEmailForUser(id), expected);
  assert.equal(placeholderEmailForUser(id), expected);
  assert.equal(placeholderEmailForUser(id.toUpperCase()), expected);
  assert.equal(PLACEHOLDER_EMAIL_DOMAIN, 'users.grocerybunny.invalid');
  assert.notEqual(placeholderEmailForUser(id), placeholderEmailForUser(randomUUID()));
});

test('placeholder email rejects non-UUID identifiers', () => {
  assert.throws(() => placeholderEmailForUser('not-a-uuid'), TypeError);
  assert.throws(() => placeholderEmailForUser(''), TypeError);
  assert.throws(() => placeholderEmailForUser(null), TypeError);
  assert.throws(
    () => placeholderEmailForUser('123e4567-e89b-12d3-a456-42661417400'),
    TypeError,
  );
});

test('placeholder detection reserves the entire users.grocerybunny.invalid domain', () => {
  const id = randomUUID();
  const placeholder = placeholderEmailForUser(id);
  assert.equal(isPlaceholderEmail(placeholder), true);
  assert.equal(isPlaceholderEmail(placeholder.toUpperCase()), true);
  assert.equal(isPlaceholderEmail(` ${placeholder} `), true);
  assert.equal(isPlaceholderEmail('real@example.com'), false);
  assert.equal(isPlaceholderEmail('user-abc@users.grocerybunny.invalid'), true);
  assert.equal(isPlaceholderEmail('anything.else@users.grocerybunny.invalid'), true);
  assert.equal(
    isPlaceholderEmail('  MixedCase@USERS.GROCERYBUNNY.INVALID  '),
    true,
  );
  assert.equal(isPlaceholderEmail('user@sub.users.grocerybunny.invalid'), false);
  assert.equal(isPlaceholderEmail('x@users.grocerybunny.invalid.'), true);
  assert.equal(isPlaceholderEmail('x@USERS.GROCERYBUNNY.INVALID.'), true);
  assert.equal(isPlaceholderEmail('  x@USERS.GROCERYBUNNY.INVALID.  '), true);
  assert.equal(
    isPlaceholderEmail('anything.else+tag@users.grocerybunny.invalid.'),
    true,
  );
  assert.equal(isPlaceholderEmail('x@users.grocerybunny.invalid..'), true);
  assert.equal(isPlaceholderEmail('x@sub.users.grocerybunny.invalid.'), false);
  assert.equal(isPlaceholderEmail(null), false);
});

test('trailing-dot reserved-domain variants are rejected but real addresses keep their behavior', () => {
  const trailingDotVariants = [
    'x@users.grocerybunny.invalid.',
    'x@USERS.GROCERYBUNNY.INVALID.',
    '  x@USERS.GROCERYBUNNY.INVALID.  ',
    'arbitrary.local+tag@users.grocerybunny.invalid.',
  ];
  for (const email of trailingDotVariants) {
    assert.throws(() => normalizeContactEmail(email), TypeError);
    assert.throws(() => assertDeliverableEmail(email), /placeholder/i);
    assert.equal(publicContactEmail(email, null), null);
    assert.equal(publicContactEmail('real@example.com', email), null);
  }

  assert.equal(normalizeEmail('  Real.Person@Example.COM  '), 'real.person@example.com');
  assert.equal(normalizeEmail('Real.Person@Example.COM.'), 'real.person@example.com.');
  assert.equal(normalizeContactEmail('Real.Person@Example.COM'), 'real.person@example.com');
  assert.equal(assertDeliverableEmail('Real.Person@Example.COM'), 'real.person@example.com');
  assert.equal(
    publicContactEmail('Real.Person@Example.COM', null),
    'real.person@example.com',
  );
});

test('real contact emails are normalized and entire reserved domain rejected', () => {
  assert.equal(normalizeEmail('  Real.Person@Example.COM '), 'real.person@example.com');
  assert.equal(normalizeContactEmail('  Real.Person@Example.COM '), 'real.person@example.com');
  assert.throws(() => normalizeContactEmail('not-an-email'), TypeError);
  const placeholder = placeholderEmailForUser(randomUUID());
  assert.throws(() => normalizeContactEmail(placeholder), TypeError);
  assert.throws(() => normalizeContactEmail(placeholder.toUpperCase()), TypeError);
  assert.throws(
    () => normalizeContactEmail('  arbitrary.local@USERS.GROCERYBUNNY.INVALID '),
    /Placeholder addresses cannot be used as contact email/,
  );
});

test('reserved-domain addresses are never deliverable or exposed as contact info', () => {
  const placeholder = placeholderEmailForUser(randomUUID());
  const arbitraryReserved = '  Anyone@USERS.GROCERYBUNNY.INVALID  ';
  assert.throws(() => assertDeliverableEmail(placeholder), /placeholder/i);
  assert.throws(() => assertDeliverableEmail(arbitraryReserved), /placeholder/i);
  assert.equal(assertDeliverableEmail('Real@Example.com'), 'real@example.com');

  assert.equal(publicContactEmail(placeholder, null), null);
  assert.equal(publicContactEmail(arbitraryReserved, null), null);
  assert.equal(publicContactEmail('real@example.com', null), 'real@example.com');
  assert.equal(
    publicContactEmail(placeholder, 'Contact@Example.com'),
    'contact@example.com',
  );
  assert.equal(publicContactEmail(placeholder, placeholder), null);
  assert.equal(publicContactEmail(placeholder, arbitraryReserved), null);
});

test('database client refuses to initialize without DATABASE_URL', () => {
  assert.throws(
    () => createDb({ connectionString: '' }),
    /DATABASE_URL is required/,
  );
});
