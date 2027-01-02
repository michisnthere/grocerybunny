# Grocery Bunny — V1 Product Requirements

**Status:** Confirmed product scope baseline for V1. Documentation only.  
**Audience:** Product, architecture, backend, frontend, data, and release work for DC3, DC4, DC5, DC6, BE1, INT1, and REL1.  
**Related documents:** `AGENTS.md`, `docs/architecture/owner-design-decisions.md`, and `docs/roadmap.md`.

This document is the canonical product requirements baseline for Grocery Bunny V1. It replaces older multi-user and public-service product assumptions in earlier project documents.

---

## 1. Product Purpose and Scope

Grocery Bunny is a private grocery-planning and deal-discovery application for one household.

V1 helps the household:

- Find current grocery deals across its selected retailers.
- Compare prices for confirmed equivalent products privately.
- Preserve promotion conditions and price reliability.
- Organize shared grocery lists and saved deal collections.
- Use private, authenticated access for one shared household account.

V1 is not a public service, a social product, or a commercial multi-user platform.

## 2. Confirmed Account and Privacy Model

- Use one shared household account and one shared login.
- Use one shared set of household preferences, selected retailer locations, generated deal collections, saved collections, and grocery lists.
- Do not add individual family-member accounts, profiles, or membership management.
- Do not add public registration or public access.
- Do not add public sharing, public collections, public deal pages, or public profiles.
- Do not distribute V1 as a public or commercial multi-user service.
- Authentication and authorization remain required. The household account must be protected by secure login and backend authorization.
- Derive the household account identity from the verified session. Do not trust an account ID supplied by the client.
- Existing schema concepts named `user` or `user_id` map to the single shared household account in V1. `user_profiles` means shared account settings, not a family-member profile.

Open questions:
- How the single shared household account is provisioned and recovered without public registration. This needs an owner decision and must not be invented.

## 3. Retailer Scope and Locations

V1 supports only these retailers:

- Mariano's
- Garden Fresh Market
- Jewel-Osco

Walmart and Target are out of scope. Sam's Club is excluded. Do not add other retailers without a new owner decision.

Use the household's 60089 reference area to identify the nearest suitable supported locations:

- Mariano's: use the Lake Zurich location.
- Garden Fresh Market: use the nearest suitable location.
- Jewel-Osco: use the nearest suitable location.

Do not silently select a default location. The household must review and confirm its selected locations. Location-specific prices and promotions apply only to that store.

## 4. Retrieval, Flyer Inspection, and Validation Workflow

V1 may explore a user-initiated retrieval of a publicly offered retailer flyer, one source at a time. The workflow must distinguish four steps:

1. **User-initiated retrieval:** the household initiates retrieval of a flyer from the retailer's official, publicly accessible page.
2. **AI-assisted inspection and extraction:** an approved model inspects the flyer and extracts candidate products, prices, promotion terms, dates, and other fields.
3. **Deterministic validation:** deterministic rules check candidate information against the original source before acceptance.
4. **Household-private storage and display:** accepted information is stored and displayed only inside the private household app.

The intended exploratory workflow may use a web agent to download a flyer from the retailer's official, publicly accessible page and then inspect it.

Required retrieval and review rules:

- Public accessibility does not automatically establish permission for every form of automated retrieval, extraction, storage, or reuse.
- Do not assume written retailer permission is always mandatory for a single manual, household-initiated retrieval.
- Evaluate each retailer's actual website terms, source restrictions, and technical access conditions accurately.
- Do not invent or misattribute website terms, including terms from similarly named businesses.
- Private household use does not automatically override retailer terms.
- Keep retailer-specific authorization questions explicit and evidence-based. Do not impose a universal rule that the available evidence does not support.
- Do not implement unattended recurring crawling or scheduled scraping in V1.
- Do not bypass CAPTCHA, login, anti-bot protections, or other access controls.
- Do not perform bulk collection.
- The original flyer remains the source of truth.
- Extracted information must be checked against the source before it is treated as verified.
- A retailer source must not be enabled without an evidence-based decision for that retailer and source.

## 5. Deal Generation and Product Behavior

- The household explicitly starts deal generation with a "Generate My Deals" action.
- The household configures shared preferences for retailers, categories, and product interests.
- Only currently-on-sale products qualify as deals.
- Reuse fresh household retailer data and refresh it when stale.
- Do not use scheduled or automatic deal scraping or generation in V1.
- Handle concurrent household requests without unnecessarily duplicating retailer collection work.
- A failure at one retailer must not block results from other retailers.
- Never fabricate prices, promotions, product details, or availability.
- Rank deals using these weights:
  - Relevance to household preferences: 60%.
  - Savings: 25%.
  - Price: 15%.
- Exclude expired promotions from active deal results.
- Preserve coupon, membership, quantity, BOGO, and multi-buy conditions.
- Never confuse regular and sale prices.
- Do not present unreliable or missing prices as verified savings.
- If a refresh fails, preserve and show the last successful data only when it is still authorized and unexpired, with a clear stale warning.
- Approximate product matches must be clearly labeled as not confirmed equivalents.
- Approximate product matches cannot support verified savings or definitive lowest-price claims.
- Saved collections preserve the displayed snapshot, subject to applicable retention and removal rules.
- When retailer permission is revoked or removal is required, immediately stop affected collection, remove affected deals from active catalogs and saved collections, preserve unaffected saved deals, and keep only minimal legally permitted audit evidence.

## 6. Price History, Retention, and Source Removal

- Original flyer files must be discarded after a maximum of 7 days.
- Extracted retailer data must be discarded after a maximum of 30 days.
- Store price observations for no more than 30 days.
- All limits are subject to stricter retailer-imposed, contractual, or legal requirements. A shorter applicable restriction takes precedence.
- Store timestamps and preserve provenance and authorization references.
- Distinguish user-created preferences and shopping-list state from retailer-derived source data. Retaining a user preference does not permit retaining original retailer data indefinitely.
- Saved deal snapshots must not preserve retailer-derived pricing or promotion information beyond applicable retention limits unless the source explicitly permits it.
- Saved collection identity and unaffected user-created collection state may persist, but expired or removed retailer-derived deal fields must be removed or redacted.
- Expired promotions must not qualify as current deals.
- Historical price observations within the allowed window may remain available for eligible uses.
- Do not use historical or expired observations to represent current prices.
- Affected data must be removed from active catalogs, collections, and caches when required. Preserve unaffected data.
- Audit records must contain only minimal permission and removal evidence. Do not store retailer product content or prohibited personal data in audit records.

Remaining operational questions:
- Exact removal procedure for backups, derived data, and external caches.
- Audit record retention duration.
- Exact presentation of unavailable deals in saved collections.

## 7. AI Extraction and Model Policy

- AI may extract candidate information and flag missing, inconsistent, or suspicious data.
- AI cannot independently approve or publish data.
- Deterministic validation is required before accepted or verified status.
- Uncertainty must remain unverified or be rejected.
- Preserve provenance from accepted records to source evidence.
- Use only approved free models through OpenRouter.
- Do not use paid fallbacks.
- Stop or retry later when free inference is unavailable.
- Record model and prompt versions for extraction provenance.
- Do not send retailer material to a model without checking applicable source terms or authorization requirements.
- Quality objective: achieve the best possible extraction accuracy and reliability within a free-only budget.

Existing synthetic DC2 test evidence is provisional only:
- Particle-1 Free passed 6/6.
- Gemma 4 26B Free passed 6/6.
- NVIDIA Nemotron vision requests failed with upstream HTTP 503 errors.
- These results do not establish production readiness.

Explicitly unresolved:
- The final approved free-model allowlist.

## 8. Price Comparison and Product Matching

- Compare confirmed equivalent products across supported retailers privately for the household.
- Identify the lowest verified price only for confirmed equivalent products.
- Display unit prices only when product quantities and units are sufficiently reliable.
- Preserve reliable product size, unit, and promotion conditions in comparisons.
- Keep confirmed equivalents separate from approximate matches.
- Approximate matches must be clearly labeled and must not enter exact-equivalence calculations.
- Do not use approximate matches to claim verified savings or definitive lowest-price results.
- When sources conflict, check authorization and reliability before recency. If equally authorized and reliable, prefer the newest verified information. Do not present unresolved material conflicts as verified facts.

## 9. Shopping Workflow, Grocery Lists, and Saved Collection Requirements

- Generated deals themselves function as the household's shopping list.
- Expected workflow: generate deals across selected retailers, browse the resulting deal list, use the deals as the shopping list, and check off products while shopping.
- Do not require manual transfer of generated deals into a separate grocery list.
- Avoid duplicating the deal list and grocery list as two independent V1 workflows.
- The household can still add, edit, remove, and check off items and use quantities, categories, and estimated prices where available.
- Persist household state and saved collections to the shared household account.
- Support multiple grocery lists and multiple saved collections in the data model, even if V1 uses generated deals as the shopping list.
- Collections and lists are private to the household. They are not public and cannot be shared outside the household.
- PDF and PNG exports use dedicated print/export layouts, not application screenshots.
- V1 has no newsletters, email notifications, or automated contributor-style or approval emails.

## 10. Product Catalog and Eligibility

- Generate an initial generic catalog of suggested products.
- The household can select products it regularly purchases, remove irrelevant suggestions, add products not already listed, edit product preferences, and change selections over time.
- Suggested categories:
  1. Produce.
  2. Meat, poultry, and seafood.
  3. Dairy and eggs.
  4. Bakery and bread.
  5. Pantry and cooking essentials.
  6. Frozen foods.
  7. Snacks and sweets.
  8. Beverages.
  9. Household essentials.
- The initial catalog should include common products such as fruit, vegetables, meat, milk, eggs, bread, rice, pasta, snacks, beverages, toilet paper, paper towels, laundry detergent, and dish soap.
- The catalog is a starting suggestion, not a mandatory product restriction.
- The household has no dietary restrictions. The preference system should still allow future customization.
- The structured initial catalog for the app is maintained in `src/data/productCatalog.js`.
- Restrict recommendations to ordinary food, beverages, and household grocery essentials.
- Exclude other retail categories, retailer-prohibited items, and legally restricted items.
- Validate extracted products against the product eligibility policy.
- Do not treat every product in a flyer as eligible.
- Keep category classification consistent across retailers.

Explicitly unresolved:
- Whether there are additional household-essential product categories beyond the initial suggested catalog.

## 11. Technology Constraints

Retain approved technologies where they fit the single-household V1:

- React and Vite frontend.
- Vercel hosting and serverless APIs.
- Neon PostgreSQL.
- Better Auth for authentication.
- Drizzle ORM where already selected.
- Inngest only where durable background coordination is genuinely useful. Do not assume Inngest or other background infrastructure is required for the simple on-demand household workflow.
- Node.js with JavaScript ES modules.

Keep secrets server-side. Do not expose private environment variables through Vite client variables.

## 12. Out of Scope for V1

- Public registration, public access, public deal pages, or public collections.
- Public sharing, collaborative collections, or social features.
- Individual family-member accounts, profiles, or memberships.
- Commercial multi-user distribution.
- Scheduled or automatic retailer scraping.
- Unattended recurring crawling or bulk collection.
- Recurring automatic deal generation.
- Email notifications, newsletters, marketing email, or automated contributor-style or approval emails.
- Social login.
- Native mobile applications.
- Advanced recommendation algorithms.
- Additional retailers beyond Mariano's, Garden Fresh Market, and Jewel-Osco.
- Admin dashboard or admin-facing management UI.

## 13. Acceptance Criteria for the Product Baseline

- One shared household account can sign in and access the household's private data.
- No public registration or public access path exists.
- Preferences, retailer locations, deal collections, saved collections, and grocery lists are shared by the household account.
- Only Mariano's, Garden Fresh Market, and Jewel-Osco are active V1 retailer targets.
- Flyer retrieval is user-initiated and follows the evidence-based retrieval rules in section 4.
- AI output is candidate-only and passes deterministic validation against the source before acceptance.
- Only currently-on-sale promotions qualify as active deals.
- Expired promotions do not appear as current deals.
- Ranking follows 60/25/15.
- Missing or unreliable prices never become verified savings.
- Stale fallback shows a clear warning and only displays authorized, unexpired data.
- One retailer failure does not block other retailers.
- Approximate matches are labeled and do not support verified savings or lowest-price claims.
- Original flyer files are discarded after a maximum of 7 days, subject to shorter limits.
- Extracted retailer data is discarded after a maximum of 30 days, subject to shorter limits.
- Price observations are retained for no more than 30 days, subject to shorter source limits.
- Saved snapshots do not preserve retailer-derived pricing or promotion information beyond applicable retention limits unless the source explicitly permits it.
- Generated deals function as the household shopping list and can be checked off without manual transfer.
- The initial suggested product catalog is editable by the household and is maintained as structured app data.
- The household can review and confirm its supported retailer locations for the 60089 reference area.
- Free-model-only routing is used with no paid fallback.
- No public-service or commercial multi-user launch behavior is included.
- No newsletters, email notifications, or automated contributor-style or approval emails are included.
