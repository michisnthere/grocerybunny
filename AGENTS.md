# Grocery Bunny — Project Steering

## 1. Project Overview

Grocery Bunny is a private grocery-planning and deal-discovery application for one household.

The goal is to help the household find relevant grocery deals across multiple retailers, compare prices for equivalent products, organize grocery lists, and make more informed shopping decisions.

The application is being built independently, not as an extension of the previous Base44 application. Any recovered Base44 source is reference material only. Do not preserve its old architecture or visual design unless explicitly instructed.

The product should feel polished, approachable, and distinctive. Its visual identity draws inspiration from modern cottagecore and garden aesthetics, using warm neutrals, natural greens, soft accent colors, and subtle organic details. It should not feel childish or like a generic admin dashboard.

The canonical product requirements are in `docs/product-requirements.md`. The owner decisions are in `docs/architecture/owner-design-decisions.md`. The V1 roadmap is in `docs/roadmap.md`.

## 2. V1 Product Model and Account Scope

Grocery Bunny V1 is for one private household, not a public or commercial multi-user service.

- Use one shared household account and one shared login.
- Share one set of household preferences, selected retailer locations, generated deal collections, saved collections, and grocery lists.
- Do not add individual family-member accounts, profiles, or membership management.
- Do not add public registration, public access, public sharing, public collections, or public deal pages.
- Do not distribute V1 as a public or commercial multi-user service.
- Authentication and authorization still apply. The household must have a secure login, and every private resource operation must be authorized.
- Treat `user` and `user_id` in existing schema discussions as the single shared household account unless a later owner decision changes this.
- The household can compare prices and deals across its selected retailers privately.

## 3. Core Product Features — Initial Version

### Retailer Scope
- The initial supported retailers are:
  - Mariano's
  - Garden Fresh Market
  - Jewel-Osco
- Walmart and Target are out of scope. Sam's Club is excluded. Do not add other retailers in V1.
- No retailer source may be enabled without an evidence-based decision for that retailer and source. Public accessibility alone does not settle every term or reuse question.

### Retailer Locations
- Use the household's 60089 reference area to identify the nearest suitable supported locations.
- Mariano's: specifically use the Lake Zurich location.
- Garden Fresh Market: use the nearest suitable location.
- Jewel-Osco: use the nearest suitable location.
- Do not silently select a default location. The household must review and confirm its selected locations.
- Location-specific prices and promotions apply only to that store.

### Suggested Product Catalog
- Generate an initial generic catalog of suggested products.
- The household can select products it regularly purchases, remove irrelevant suggestions, add products not already listed, edit product preferences, and change selections over time.
- Suggested categories: Produce; Meat, poultry, and seafood; Dairy and eggs; Bakery and bread; Pantry and cooking essentials; Frozen foods; Snacks and sweets; Beverages; Household essentials.
- The initial catalog should include common products such as fruit, vegetables, meat, milk, eggs, bread, rice, pasta, snacks, beverages, toilet paper, paper towels, laundry detergent, and dish soap.
- The catalog is a starting suggestion, not a mandatory product restriction.
- The household has no dietary restrictions. The preference system should still allow future customization.
- The structured initial catalog for the app is maintained in `src/data/productCatalog.js`.

### User-Initiated Flyer Retrieval and Inspection
V1 may explore a user-initiated retrieval of a publicly offered retailer flyer, one source at a time. Distinguish these steps:

1. A household user initiates retrieval of a flyer from the retailer's official, publicly accessible page.
2. AI-assisted inspection and extraction identifies candidate information from that flyer.
3. Deterministic validation checks extracted information against the original source.
4. Accepted information is stored and displayed only within the household-private app.

The intended exploratory workflow may use a web agent to download a flyer from the retailer's official, publicly accessible page and then inspect it. Apply these rules:

- Public accessibility does not automatically establish permission for every form of automated retrieval, extraction, storage, or reuse.
- Do not assume written retailer permission is always mandatory for a single manual, household-initiated retrieval.
- Evaluate each retailer's actual website terms, source restrictions, and technical access conditions accurately.
- Do not invent or misattribute website terms.
- Private household use does not automatically override retailer terms.
- Keep retailer-specific authorization questions explicit and evidence-based instead of imposing a universal rule.
- Do not implement unattended recurring crawling or scheduled scraping in V1.
- Do not bypass CAPTCHA, login, anti-bot protections, or other access controls.
- Do not perform bulk collection.
- The original flyer remains the source of truth.
- Extracted information must be checked against the source before it is treated as verified.

### Deal Generation and Product Behavior
- The household explicitly initiates deal generation through a "Generate My Deals" action.
- The household configures shared preferences such as stores, product categories, and other relevant shopping preferences.
- Only currently-on-sale products qualify as deals.
- Reuse fresh household retailer data and refresh it when stale.
- Do not implement scheduled or automatic deal scraping or generation in V1.
- Handle concurrent household requests without unnecessarily duplicating retailer collection work.
- One retailer failing must not prevent successful results from other retailers.
- Never fabricate prices, promotions, product details, or availability.
- Rank deals using 60% relevance to household preferences, 25% savings, and 15% price.
- Exclude expired promotions from active deal results.
- Preserve coupon, membership, quantity, BOGO, and multi-buy conditions.
- Never confuse regular and sale prices.
- Do not present unreliable or missing prices as verified savings.
- If a refresh fails, preserve the last successful data when it is still authorized and unexpired, and show a clear stale warning.
- Approximate product matches must be clearly labeled and cannot support verified savings or definitive lowest-price claims.

### Weekly Deals and Price Comparison
- Browse, search, filter, and sort available deals for the household.
- Display product images, retailer information, regular prices, promotional prices, promotion conditions, and expiration information when available.
- Compare confirmed equivalent products across supported retailers privately for the household.
- Identify the lowest verified price only for confirmed matches.
- Display unit prices only when product quantities and units are sufficiently reliable.
- Preserve promotion conditions so that prices are not misleading.
- Do not treat uncertain product matches as confirmed equivalents.

### Shopping Workflow, Grocery Lists, and Collections
- Generated deals themselves function as the household's shopping list.
- Expected workflow: generate deals across selected retailers, browse the deal list, use the deals as the shopping list, and check off products while shopping.
- Do not require manual transfer of generated deals into a separate grocery list.
- Avoid duplicating the deal list and grocery list as two independent V1 workflows.
- The household can still add, edit, remove, and check off items and use quantities, categories, and estimated prices where available.
- Persist household state to the shared household account.
- Support multiple saved collections and multiple grocery lists in the underlying data model, even if the V1 interface uses generated deals as the shopping list.
- Saved collections belong to the household. They are not public.

### Other Features
- Seasonal Picks.
- Household preferences and settings.
- PDF and PNG exports for deal collections and grocery lists.
- Exports should use dedicated print/export layouts rather than screenshots of the application.
- V1 has no newsletters, email notifications, or automated contributor-style or approval emails.

## 4. Data, AI, and Retention Rules

- Maintain clear distinctions between:
  - Canonical products and retailer-specific product listings.
  - Price observations and promotional deals.
  - Shared catalog collection runs and household generation requests.
  - Shared retailer catalog data and household-specific generated collections.
- Preserve provenance from accepted records to the original source evidence.
- Preserve price history rather than overwriting historical observations.
- Original flyer files: discard after a maximum of 7 days.
- Extracted retailer data: discard after a maximum of 30 days.
- Price observations: retain for no more than 30 days.
- All retention limits are subject to stricter retailer-imposed, contractual, or legal requirements. A shorter applicable restriction takes precedence.
- Distinguish user-created preferences and shopping-list state from retailer-derived source data. Retaining a user preference does not permit retaining original retailer data beyond its limit.
- Saved deal snapshots must not preserve retailer-derived pricing or promotion information beyond applicable retention limits unless the source explicitly permits it. Reconcile saved snapshot cleanup with household collection retention.
- Expired promotions must not qualify as current deals. Historical price observations may remain within the allowed retention window.
- AI may extract and flag inconsistencies but cannot independently approve or publish data. Deterministic validation is required before data is treated as accepted or verified.
- Use only approved free models through OpenRouter. Do not use paid fallbacks. Stop, wait, or retry later when free inference is unavailable.
- Existing synthetic test evidence is provisional only: Particle-1 Free passed 6/6 and Gemma 4 26B Free passed 6/6; NVIDIA Nemotron vision requests failed with upstream HTTP 503 errors. This does not establish production readiness.
- Saved generated collections should retain a reliable snapshot of the prices and promotion details displayed when they were generated, only within the applicable retention and removal rules.
- When source permission is revoked or data must be removed, stop collection, remove affected deals from active catalogs and saved collections, preserve unaffected deals, and keep only minimal permitted audit evidence.
- Use conservative product matching. Brand, product name, size, variant, packaging, and other identifiers may all matter when determining equivalence.

## 5. Approved Technology and Architecture

The following decisions are approved unless the owner changes them after discussing tradeoffs:

- Frontend: React + Vite.
- Hosting and deployment: Vercel.
- Backend: Node.js Vercel serverless functions with JavaScript ES modules.
- Database: Neon PostgreSQL.
- Authentication: Better Auth.
- Database ORM: Drizzle ORM.
- Background coordination: Inngest only where durable background coordination is genuinely useful. Do not assume Inngest or other background infrastructure is required for the simple on-demand household workflow.
- Deal storage: shared normalized retailer catalog plus household-specific generated collections.

Use Vercel Node.js functions for backend HTTP endpoints. Use Neon's pooled connection for application runtime and a direct connection for database migrations where appropriate.

All secrets and credentials must remain server-side. Never expose private environment variables through Vite client-side variables.

## 6. Security and Reliability

- Treat all client input as untrusted.
- Authenticate and authorize every private resource operation.
- Derive the shared household account ID from the verified session, never from an untrusted request parameter.
- Reject unauthenticated access and prevent access or changes to resources by changing IDs.
- Never expose secrets, database credentials, or retailer credentials to the browser.
- Do not bypass CAPTCHA, authentication, anti-bot protections, or other retailer access restrictions.
- Validate and normalize retailer data before storing it.
- Preserve previously valid data when a collection attempt fails, only when it remains authorized and unexpired, and label it stale when appropriate.
- Make any background work retry-safe and idempotent.
- Avoid duplicate jobs and duplicate records where practical.
- Do not silently treat incomplete or stale data as current.
- Enforce removal and retention rules for source data, saved collections, and minimal audit records.

## 7. Deferred or Excluded Features

These are not part of the initial implementation unless a milestone explicitly brings them into scope with owner approval:

- Scheduled or automatic retailer scraping.
- Unattended recurring crawling or bulk collection.
- Recurring automatic deal generation.
- Weekly deal email delivery, email notifications, or newsletters.
- Email verification, newsletter subscription, deal notification, and automated contributor-style or approval emails.
- Social login.
- Public registration, public access, public deal pages, or public collections.
- Sharing lists or collections outside the household.
- Individual family-member accounts, profiles, or memberships.
- Public or commercial multi-user distribution.
- Native mobile applications.
- Advanced recommendation algorithms.
- Additional retailers beyond the initial three.
- Admin dashboard and admin-facing management UI.

Any future email functionality requires a separate owner decision.

## 8. Open Owner Decisions

Do not invent answers for these unresolved matters:

- Whether there are additional household-essential product categories beyond the initial suggested catalog.
- The final approved free-model allowlist.
- Whether any additional retailer-specific access or retention restrictions apply.
- The exact nearest suitable Garden Fresh Market and Jewel-Osco locations for the 60089 area and the location verification process.
- The method for provisioning and recovering the single shared household account without public registration.
- Exact removal procedure for backups, derived data, and external caches; audit record retention duration; and exact presentation of unavailable deals.
- Detailed retailer-specific terms and permission questions that need evidence before a source is enabled.

## 9. Agent Workflow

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

## 10. Current Development Priority

The immediate priority is to keep the documentation baseline consistent and establish a sound initial database design that fits the private single-household V1, including the structured suggested product catalog and retention schedule.

The agent should help evaluate the proposed data model, identify missing entities and relationships, and recommend appropriate constraints and indexes.

The schema should support the initial product requirements without prematurely implementing deferred features or preserving multi-user complexity that V1 does not need.

Do not begin implementation of unrelated application features until the database design and its migration plan have been reviewed and approved.
