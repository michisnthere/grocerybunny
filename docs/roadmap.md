# Grocery Bunny — V1 Product Roadmap

**Status:** Canonical V1 roadmap for the confirmed private, single-household product. Documentation only.  
**Related documents:** `AGENTS.md`, `docs/product-requirements.md`, and `docs/architecture/owner-design-decisions.md`.

This roadmap preserves the original milestone names and order. It adapts the work to one shared household account and removes public-service, public-registration, and commercial multi-user launch assumptions.

V1 uses one shared household account for private family use. Authentication still exists, but it protects one shared account. Preferences, retailer location selections, deal collections, saved collections, and grocery lists belong to the household.

---

## 1. DC3 — Data Collection Architecture

**Purpose:** Define how Grocery Bunny retrieves publicly offered retailer flyers, inspects them, validates extracted information, and stores household-private deal data.

**Milestone work:**
- Define the evidence-based, source-by-source flyer retrieval and inspection workflow.
- Separate user-initiated flyer retrieval, AI-assisted extraction, deterministic validation, and household-private storage/display.
- Define provenance, freshness, validation, price reliability, promotion conditions, retention, removal, and audit requirements, including 7-day original-flyer retention and 30-day extracted-data and price-observation retention.
- Define retention cleanup for saved snapshots so retailer-derived pricing and promotion fields do not exceed applicable limits unless the source permits it.
- Define how one retailer failure is isolated from other retailers.
- Record retailer-specific authorization and terms questions instead of applying an unsupported universal rule.
- Keep the three approved retailer targets: Mariano's, Garden Fresh Market, and Jewel-Osco.

**Exit criteria:**
- Architecture clearly distinguishes retrieval, extraction, validation, and household-private storage.
- Retrieval rules state that public accessibility does not settle all terms or reuse questions.
- No unattended recurring crawling, scheduled scraping, bulk collection, or access-control bypass is included.
- Open retailer-specific term questions are explicit and evidence-based.

## 2. DC4 — First Retailer Proof of Concept

**Purpose:** Prove the authorized, user-initiated flyer workflow on one source before scaling to more retailers.

**Milestone work:**
- Select one source at a time for exploratory retrieval and inspection.
- Test user-initiated retrieval of a publicly offered flyer from the retailer's official page where the actual terms and technical conditions support it. Start with evidence-based source evaluation for the approved 60089-area locations, including Mariano's Lake Zurich.
- Test AI-assisted extraction only with approved free models through OpenRouter, with no paid fallback. Synthetic DC2 evidence is provisional only: Particle-1 Free passed 6/6, Gemma 4 26B Free passed 6/6, and NVIDIA Nemotron vision had HTTP 503 failures.
- Validate extracted fields deterministically against the original flyer and verify the 7-day flyer and 30-day extracted-data limits.
- Confirm that uncertain or incomplete candidates remain unverified or rejected.
- Document evidence, provenance, failure handling, and source-specific term findings.

**Exit criteria:**
- One proof-of-concept source produces candidates with traceable evidence.
- Deterministic validation is required before any candidate is treated as verified.
- AI does not approve or publish data independently.
- Source-specific authorization or terms questions are recorded accurately.
- No scheduled or recurring collection is added.

## 3. DC5 — Normalization and Database Integration

**Purpose:** Store validated retailer data, price observations, promotions, provenance, household preferences, and snapshots in the approved database.

**Milestone work:**
- Implement canonical product and retailer listing distinctions.
- Store price observations and promotions with provenance, locations, conditions, and timestamps.
- Enforce validation, freshness, price-reliability, and retention rules.
- Enforce a maximum 7-day retention period for original flyer files and a maximum 30-day period for extracted retailer data, subject to source restrictions and any shorter limit.
- Enforce a maximum 30-day price-observation retention period, subject to source restrictions and any shorter limit.
- Ensure saved snapshots do not retain retailer-derived pricing or promotion information beyond applicable retention limits unless the source explicitly permits it.
- Store household preferences, selected retailer locations, deal requests, saved collections, and grocery lists under the shared household account.
- Support the editable initial suggested product catalog stored in `src/data/productCatalog.js`.
- Keep shared retailer catalog data separate from household-specific generated collections.
- Preserve minimal permission and removal audit records without retailer content or prohibited personal data.

**Exit criteria:**
- Database integration stores only accepted, validated data.
- Provenance links accepted records to source evidence.
- Household ownership is enforced by backend and database constraints where applicable.
- Retention and removal behavior follows source requirements.
- No multi-user membership or public-sharing model is added.

## 4. DC6 — End-to-End Data Verification

**Purpose:** Verify that the full path from user-initiated flyer retrieval through deterministic validation to household-private display produces trustworthy deals.

**Milestone work:**
- Verify original flyer evidence against extracted and accepted data.
- Verify regular-price and sale-price handling, promotion conditions, expiration, and savings reliability.
- Verify coupon, membership, quantity, BOGO, and multi-buy conditions.
- Verify stale-data fallback shows a clear warning and only displays authorized, unexpired data.
- Verify one retailer failure does not block other retailers.
- Verify approximate product matches are labeled and cannot support verified savings or lowest-price claims.
- Verify conflicting-source resolution follows authorization and reliability before recency.
- Verify current deals exclude expired promotions and unreliable savings.

**Exit criteria:**
- End-to-end checks confirm accepted deals match the source evidence.
- Missing or unreliable prices never become verified savings.
- Fresh, stale, expired, failed, and unavailable states are distinguishable.
- The original flyer remains the source of truth.
- Verification uses synthetic or approved test data without unauthorized retailer access.

## 5. BE1 — Backend and Authentication

**Purpose:** Provide secure login and backend services for one shared household account.

**Milestone work:**
- Implement Better Auth login for one shared household account.
- Do not add public registration, member accounts, family-member profiles, or membership management.
- Derive the household account ID from the verified session.
- Enforce authorization for every private resource operation.
- Persist shared household preferences, selected retailer locations, generated deal collections, saved collections, and grocery lists.
- Implement preference, location, generation, collection, list, export, and removal APIs for the household.
- Implement household location selection using the 60089 reference area, Mariano's Lake Zurich, and nearest suitable Garden Fresh Market and Jewel-Osco locations with explicit household confirmation.
- Implement the editable product catalog and generated-deals-as-shopping-list workflow so the household can select, add, remove, and check off products without manual transfer into a separate list.
- Implement ranking with 60% relevance, 25% savings, and 15% price.
- Implement deterministic validation, provenance, retention, removal, and stale-data rules in backend paths, including the 7-day flyer and 30-day extracted-data limits.
- Do not include automated contributor-style or approval emails.
- Use Inngest only if durable background coordination is genuinely useful for the chosen on-demand workflow. Do not require background infrastructure by default.

**Exit criteria:**
- One shared household account can sign in and use the app securely.
- No public registration or public access path exists.
- Private data is accessible only through the authenticated household account.
- Preferences and collections belong to the household, not individual family members.
- Backend paths enforce authorization, retention, removal, freshness, and price-reliability rules.
- No paid AI fallback is possible.

## 6. INT1 — Frontend and Backend Integration

**Purpose:** Connect the React + Vite frontend to the single-household backend and present private deal discovery cleanly.

**Milestone work:**
- Build sign-in, shared household preferences, the editable suggested product catalog, retailer location review and confirmation, deal generation, deal browsing, price comparison, generated-deals-as-shopping-list checking, saved collections, and exports.
- Let the household select regular products, remove irrelevant suggestions, add products, edit preferences, and change selections over time.
- Use generated deals as the shopping list and avoid a duplicate independent grocery-list workflow.
- Show clear labels for stale data, approximate matches, promotion conditions, unreliable or missing prices, and retained or removed saved-deal data under the retention limits.
- Keep deal results and saved collections private to the household.
- Remove public-service, public-registration, public-sharing, and public-collection UI assumptions.
- Display only current active deals. Do not show expired promotions as current.
- Show clear explanations when saved deals are removed due to source restrictions, while preserving unaffected deals.
- Ensure one retailer failure still shows results from other retailers.

**Exit criteria:**
- The frontend uses the authenticated shared household account.
- No public registration, public deal pages, public collections, or external sharing flows exist.
- Ranking, conditions, expiration, stale warnings, and approximate-match labels are visible and correct.
- Exports use dedicated print/export layouts.
- No V1 email notifications or newsletters exist.

## 7. REL1 — Deployment and V1 Launch Readiness

**Purpose:** Prepare a safe private deployment and launch-readiness checklist for the single-household V1.

**Milestone work:**
- Deploy the React + Vite frontend and Vercel serverless APIs.
- Configure Neon PostgreSQL, Better Auth, Drizzle migrations, and server-side secrets.
- Apply retention, removal, and minimal audit rules.
- Verify source-specific retailer terms and authorization requirements before enabling any source.
- Verify that no unattended recurring crawling or scheduled scraping runs in V1.
- Verify that no CAPTCHA, login, anti-bot, or access-control bypass exists.
- Verify that only approved free models through OpenRouter are used and that paid fallback is disabled.
- Verify that original flyer files are discarded after a maximum of 7 days, extracted retailer data after a maximum of 30 days, and price observations after a maximum of 30 days, subject to shorter limits.
- Verify that saved snapshots do not retain retailer-derived pricing or promotion information beyond applicable limits unless the source explicitly permits it.
- Verify the editable product catalog and generated-deals-as-shopping-list workflow.
- Verify that no newsletters, email notifications, or automated contributor-style or approval emails exist.
- Prepare operator procedures for source removal and saved-deal removal.
- Launch for private household use only. Do not launch as a public or commercial multi-user service.

**Exit criteria:**
- The private household can use the app securely with one shared login.
- No public registration, public sharing, public collections, or commercial multi-user distribution is present.
- Only Mariano's, Garden Fresh Market, and Jewel-Osco are included as V1 retailer targets, and only with evidence-based source decisions.
- Retention, removal, stale-data, and failure-isolation behavior is verified.
- Retailer-specific terms and unresolved owner decisions are recorded before any source is enabled.
- Any unresolved item is explicitly accepted or blocks the related launch step. Do not hide open decisions.

---

## 8. Open Owner Decisions and Constraints

These items remain unresolved and must not be silently answered:

1. Whether there are additional household-essential product categories beyond the initial suggested catalog.
2. Final approved free-model allowlist.
3. Whether any additional retailer-specific access or retention restrictions apply.
4. Exact nearest suitable Garden Fresh Market and Jewel-Osco locations for the 60089 area and the location verification process.
5. Method for provisioning and recovering the single shared household account without public registration.
6. Exact removal procedure for backups, derived data, and external caches; audit record retention duration; and exact presentation of unavailable deals.
7. Detailed retailer-specific terms and permission questions that need evidence before a source is enabled.

## 9. Roadmap Change Rules

- Preserve the milestone names and order unless the owner approves a change.
- Do not add public-service, public-registration, public-sharing, or commercial multi-user milestones.
- Do not assume Inngest or other background infrastructure is required if the on-demand household workflow does not need it.
- Do not assume written retailer permission is universally mandatory. Evaluate actual source terms and evidence for each retailer.
- Do not assume private household use overrides retailer terms.
- Update this roadmap and `docs/product-requirements.md` when an owner decision changes a requirement.
- When documents conflict, follow the precedence order in `docs/architecture/owner-design-decisions.md`: law, actual retailer permissions and restrictions, owner decisions, product requirements, architecture documents, then agent recommendations.
