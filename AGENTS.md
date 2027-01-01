# Grocery Bunny — Project Steering

## 1. Project Overview

Grocery Bunny is a personalized grocery deal discovery and shopping application.

The goal is to help users find relevant grocery deals across multiple retailers, compare prices for equivalent products, organize grocery lists, and make more informed shopping decisions.

The application is being built independently, not as an extension of the previous Base44 application. Any recovered Base44 source is reference material only. Do not preserve its old architecture or visual design unless explicitly instructed.

The product should feel polished, approachable, and distinctive. Its visual identity draws inspiration from modern cottagecore and garden aesthetics, using warm neutrals, natural greens, soft accent colors, and subtle organic details. It should not feel childish or like a generic admin dashboard.

## 2. Core Product Features — Initial Version

### User Accounts
- Users can register and log in using a username and password.
- Email addresses are optional for registration.
- Each user's grocery lists, preferences, and generated deal collections must be associated with their account.
- Users must only be able to access their own private data.
- Use the approved authentication solution rather than implementing custom password or session management.

### Personalized Deal Generation
- Users explicitly initiate deal generation through a "Generate My Deals" action.
- Users can configure preferences such as stores, product categories, and other relevant shopping preferences.
- The initial supported retailers are:
  - Mariano's
  - Garden Fresh Market
  - Jewel-Osco
- Sam's Club and all other retailers are outside V1 scope.
- Do not implement scheduled or automatic deal scraping in the initial version.
- Reuse sufficiently fresh shared catalog data rather than recollecting the same retailer data for every user.
- When catalog data is missing or stale, initiate an on-demand collection.
- Handle concurrent requests without unnecessarily duplicating retailer collection work.
- One retailer failing must not prevent successful results from other retailers.
- Never fabricate prices, promotions, product details, or availability.

### Weekly Deals
- Browse, search, filter, and sort available deals.
- Display product images, retailer information, regular prices, promotional prices, promotion conditions, and expiration information when available.
- Allow users to add products to their grocery lists.

### Price Comparison
- Compare equivalent products across supported retailers.
- Identify the lowest verified price.
- Display unit prices only when product quantities and units are sufficiently reliable.
- Preserve promotion conditions so that prices are not misleading.
- Do not treat uncertain product matches as confirmed equivalents.

### Grocery Lists
- Users can add, edit, remove, and check off grocery list items.
- Support quantities, categories, and estimated prices where available.
- Persist lists to the user's account.
- Support multiple lists in the underlying data model, even if the initial interface starts with one default list.

### Other Features
- Seasonal Picks.
- User preferences and settings.
- PDF and PNG exports for deal collections and grocery lists.
- Exports should use dedicated print/export layouts rather than screenshots of the application.

## 3. Approved Technology and Architecture

The following decisions have been made and should not be changed without discussing the tradeoffs first:

- Frontend: React + Vite.
- Hosting and deployment: Vercel.
- Database: Neon PostgreSQL.
- Authentication: Better Auth.
- Database ORM: Drizzle ORM (proposed project standard).
- Background jobs: Inngest.
- Backend: Node.js with JavaScript ES modules.
- Deal storage: shared retailer catalog plus user-specific generated collections.

Use Vercel Node.js functions for backend HTTP endpoints. Use Inngest for durable background workflows, retries, and job coordination.

Use Neon's pooled connection for application runtime and a direct connection for database migrations where appropriate.

All secrets and credentials must remain server-side. Never expose private environment variables through Vite client-side variables.

## 4. Data and Architecture Principles

Maintain clear distinctions between:

- Canonical products and retailer-specific product listings.
- Price observations and promotional deals.
- Shared catalog collection runs and individual user generation requests.
- Shared retailer catalog data and user-specific generated collections.

Preserve price history rather than overwriting historical observations.

Saved generated collections should retain a reliable snapshot of the prices and promotion details displayed when they were generated.

Use conservative product matching. Brand, product name, size, variant, packaging, and other identifiers may all matter when determining equivalence.

Design the database to support multiple saved collections and multiple grocery lists per user.

Use appropriate primary keys, foreign keys, unique constraints, indexes, and timestamps. Enforce user ownership at the backend, not merely in the frontend.

## 5. Deferred Features

These features are not part of the initial implementation unless a milestone explicitly brings them into scope:

- Scheduled or automatic retailer scraping.
- Recurring automatic deal generation.
- Weekly deal email delivery.
- Email verification and newsletter subscription workflows.
- Social login.
- Sharing lists or collections with other users.
- Native mobile applications.
- Advanced recommendation algorithms.
- Additional retailers beyond the initial three.
- Admin dashboard and admin-facing management UI.

Weekly email delivery is a potential final, optional milestone. The initial architecture may account for future compatibility, but do not implement its workflows prematurely.

## 6. Security and Reliability

- Treat all client input as untrusted.
- Authenticate and authorize every private resource operation.
- Derive the current user ID from the verified session, never from an untrusted request parameter.
- Prevent users from accessing or modifying another user's data by changing resource IDs.
- Validate and normalize retailer data before storing it.
- Never expose API keys, database credentials, or retailer access credentials to the browser.
- Do not bypass CAPTCHA, authentication, anti-bot protections, or other retailer access restrictions.
- Preserve previously valid catalog data when a collection attempt fails.
- Make background jobs retry-safe and idempotent.
- Avoid duplicate jobs and duplicate records where practical.
- Do not silently treat incomplete or stale data as current.

## 7. Agent Workflow

- Read this file before making changes.
- Inspect the existing repository before proposing or implementing architecture.
- Prefer small, focused, reviewable changes.
- Explain important architectural decisions in beginner-friendly language when reporting back.
- Do not introduce new dependencies without explaining why they are needed.
- Do not silently change an approved technology choice or architectural decision.
- Distinguish confirmed requirements from recommendations and assumptions.
- When a decision has meaningful tradeoffs, present the options and recommend one before implementation.
- For database work, propose and review the schema before creating or applying migrations.
- Never apply migrations to production or make other live infrastructure changes without explicit owner approval.
- Do not commit, push, deploy, or modify production resources unless explicitly authorized for that task.

## 8. Current Development Priority

The immediate priority is to establish a sound initial database design.

The agent should help evaluate the proposed data model, identify missing entities and relationships, and recommend appropriate constraints and indexes.

The schema should support the initial product requirements without prematurely implementing deferred features.

Do not begin implementation of unrelated application features until the database design and its migration plan have been reviewed and approved.
