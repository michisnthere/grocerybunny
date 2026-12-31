export { createAuth } from './config.js';
export { registerUser } from './register.js';
export {
  PLACEHOLDER_EMAIL_DOMAIN,
  assertDeliverableEmail,
  isPlaceholderEmail,
  isUuid,
  normalizeContactEmail,
  normalizeEmail,
  placeholderEmailForUser,
  publicContactEmail,
} from './optional-email.js';
