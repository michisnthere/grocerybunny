import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Carries the pre-generated user UUID and placeholder/real email from
 * `registerUser` into the Better Auth `user.create.before` database hook.
 * The hook runs inside the same async call chain, so no request-global state
 * is shared between concurrent registrations.
 */
export const registrationContext = new AsyncLocalStorage();
