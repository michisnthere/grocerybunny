# Grocery Bunny — Owner Design Decisions and V1 Product Specification

**Document:** `docs/architecture/owner-design-decisions.md`

**Status:** Owner-approved decisions and current product specification; implementation and permission details remain subject to the constraints below.

**Purpose:** Record product, data-governance, AI, ranking, catalog, retention, and user-experience decisions made by the Grocery Bunny owner. This document is a reference for DC3, DC4, DC5, DC6, BE1, INT1, and REL1. The canonical V1 product requirements are in `docs/product-requirements.md`; the V1 roadmap is in `docs/roadmap.md`.

Grocery Bunny is a private grocery-planning application for one household. It helps the household discover relevant grocery deals across selected retailers and use those deals to plan its shopping.

---

## 1. Decision authority and precedence

These decisions represent explicit owner choices.

Apply them alongside the approved technical architecture and applicable retailer permissions.

Precedence:

1. Applicable law and contractual obligations.
2. Actual retailer permissions and source restrictions.
3. Confirmed owner decisions in this document.
4. Approved product requirements.
5. Architecture documents.
6. Agent recommendations, which do not override owner decisions.

A retailer permission restriction always takes precedence over a more permissive owner decision.

No decision in this document independently grants permission to access, extract, process, store, retain, or display retailer data.

## 2. Confirmed owner decisions

### OD-01 — Historical price retention

**Decision:**
Retain historical price observations for up to 30 days.

Requirements:
- Applies to regular-price and sale-price observations.
- Retention is conditional on applicable source terms or authorization.
- A shorter source-imposed retention limit takes precedence.
- Expired promotions must not qualify as current deals.
- Eligible historical price observations may remain available during the permitted retention window.
- Observations must be deleted or otherwise handled when their retention period expires.

**Implementation implications:**
- Store observation timestamps.
- Enforce retention limits.
- Preserve provenance and authorization references.
- Do not use expired observations to represent current prices.

### OD-02 — Retailer permission revocation

**Decision:**
When a retailer revokes permission, immediately stop collection and remove affected data from active catalogs, collections, and caches. Preserve only legally permissible audit evidence.

Requirements:
- Stop new collection and processing immediately.
- Prevent affected data from being displayed or used in new generation requests.
- Remove affected records from active catalogs and caches.
- Initiate removal from saved collections.
- Preserve only the minimum legally permissible audit evidence.
- Ensure revocation cannot be bypassed by already queued or running jobs.

**Implementation implications:**
- Revocation must propagate to active jobs and reads.
- Permission checks must occur before each protected operation.
- Removal must account for derived records and cached results.
- Audit records must not retain prohibited retailer content.

### OD-03 — Saved collections after retailer data removal

**Decision:**
Keep saved collections, but remove affected deals and explain why they were removed.

Requirements:
- Preserve unaffected deals.
- Remove deals whose underlying retailer data is no longer authorized.
- Show an appropriate explanation or unavailable-deal message.
- Do not expose removed prices, promotional conditions, or retailer content.
- Preserve collection identity and unaffected saved items.

**Implementation implications:**
- Saved collections must support partial removal.
- Removal must not require deleting the entire collection.
- The interface should explain when a saved deal becomes unavailable.
- Any retained metadata must comply with source permissions and removal requirements.

### OD-04 — Stale retailer data

**Decision:**
When a retailer refresh fails, show the last successful data if it remains authorized and unexpired, with a clear stale warning.

Requirements:
- Preserve the last successful data after a failed refresh.
- Only display data that remains authorized.
- Never display expired promotions as current deals.
- Clearly identify stale information.
- One retailer's failure must not prevent other retailers from returning results.

**Implementation implications:**
- Track last successful refresh timestamps.
- Distinguish fresh, stale, expired, unavailable, and failed states.
- Preserve previously successful records when refreshes fail.
- Apply freshness rules independently per retailer.

### OD-05 — Expired promotions

**Decision:**
Expired promotions disappear from active deal results, but eligible price observations may remain for up to 30 days.

Requirements:
- Exclude expired promotions from active deal generation.
- Do not present expired promotions as currently available.
- Retain eligible price observations only within the approved retention window.
- Follow retailer-specific deletion and retention requirements.

**Implementation implications:**
- Promotion expiration and price-observation retention must be separate.
- Historical observations must not automatically make an expired promotion eligible.
- Deal generation must check promotion validity.

### OD-06 — Product eligibility and exclusions

**Decision:**
Restrict recommendations to ordinary food, beverages, and household grocery essentials. Exclude other retail categories.

Requirements:
- Grocery Bunny is a grocery-focused deal discovery application.
- Ordinary food and beverages qualify.
- Household grocery essentials may qualify.
- Other retail categories should not appear in recommendations.
- Retailer-prohibited and legally restricted items remain excluded.

**Implementation implications:**
- Define an explicit product eligibility policy.
- Validate extracted products against that policy.
- Avoid treating every product appearing in a retailer's flyer as eligible.
- Category classification must be consistent across retailers.

**Remaining detail:** The initial suggested product catalog is defined in OD-19. Additional household-essential product categories beyond that catalog remain an owner decision.

### OD-07 — AI extraction and validation

**Decision:**
AI may extract information and flag inconsistencies, but cannot independently approve or publish records.

Requirements:
- AI may identify candidate products, prices, promotion terms, dates, and other fields.
- AI may flag missing, inconsistent, or suspicious information.
- AI output must be validated deterministically.
- AI must never independently approve or publish catalog records.
- Uncertain candidates must remain unverified or be rejected.

**Implementation implications:**
- AI output enters an extraction-candidate workflow.
- Deterministic validation controls acceptance.
- Provenance must connect accepted records to source evidence.
- Validation failures must be observable and testable.

### OD-08 — AI model and cost policy

**Decision:**
Use approved free models through OpenRouter. Do not use paid fallbacks. Stop processing when free model capacity is unavailable.

Requirements:
- OpenRouter is the approved model gateway.
- Only approved free models may process retailer material.
- Paid model fallback is prohibited.
- If free inference is unavailable, processing must stop or enter a retryable state.
- Model approval must consider applicable source terms or permission for AI processing.
- No retailer material may be sent to a model without checking applicable source terms or authorization requirements.

**Implementation implications:**
- Configure free-model routing explicitly.
- Disable automatic paid fallbacks.
- Treat capacity and provider errors as retryable where appropriate.
- Record model and prompt versions for extraction provenance.
- Do not silently switch to paid inference.

**Quality objective:** Achieve the best possible extraction accuracy and reliability within a free-only budget.

**Existing test evidence (provisional):** Synthetic DC2 testing found Particle-1 Free passed 6/6 and Gemma 4 26B Free passed 6/6. NVIDIA Nemotron vision requests failed with upstream HTTP 503 errors. These synthetic results do not establish production readiness.

**Remaining detail:** The final approved free-model allowlist remains an owner decision.

### OD-09 — Deal ranking

**Decision:**
Use the following ranking weights:

| Factor | Weight |
|---|---:|
| Relevance to household preferences | 60% |
| Savings | 25% |
| Price | 15% |
| **Total** | **100%** |

Requirements:
- Relevance is the most important ranking factor.
- Savings and price contribute to ranking but cannot outweigh relevance by default.
- Missing or unreliable price information must not be represented as verified savings.
- Promotion conditions must be considered when evaluating savings.

**Implementation implications:**
- Preserve the approved weights in the ranking specification.
- Make ranking deterministic and testable.
- Store ranking metadata in generated collection snapshots where appropriate.
- Any future weight changes require an explicit owner decision.

### OD-10 — Product matching and cross-retailer comparison

**Decision:**
Approximate product matches may be shown separately and must be clearly labeled as not confirmed equivalents.

Requirements:
- Confirmed equivalent products and approximate matches must be distinguishable.
- Approximate matches must never be presented as exact equivalents.
- Comparisons must clearly communicate uncertainty.
- Reliable product size, unit, and promotion conditions must be considered.
- Approximate matches must not be used to claim verified savings or definitive lowest-price results.

**Implementation implications:**
- Maintain separate confirmed and approximate match classifications.
- Provide clear interface labels.
- Prevent approximate matches from entering exact-equivalence calculations.
- Preserve matching confidence and evidence where appropriate.

**Architecture follow-up:** Update the conservative matching and comparison rules in DC3.5 and DC3.7 to reflect this owner decision.

### OD-11 — Supported retailer locations

**Decision:**
Only offer verified, supported retailer locations. The household must explicitly select and confirm one location per retailer.

Requirements:
- Use the household's 60089 reference area to identify the nearest suitable supported locations.
- Mariano's: specifically use the Lake Zurich location.
- Garden Fresh Market: use the nearest suitable location.
- Jewel-Osco: use the nearest suitable location.
- No automatic default location should be silently selected. The household must review and confirm its selected locations.
- Unsupported or unverified locations cannot be selected.
- Missing location selection blocks retailer-specific generation.
- Location-specific prices and promotions must not be treated as universally available.

**Implementation implications:**
- Maintain verified retailer location records.
- Validate location support before generation.
- Persist selected locations server-side.
- Include location provenance in collection runs and saved snapshots.

### OD-12 — Conflicting authorized sources

**Decision:**
When two sources are equally authorized and reliable, prefer the newest information.

Requirements:
- Authorization must be checked before source precedence.
- Reliability must be evaluated before recency.
- If sources are equally authorized and reliable, the newest verified information takes priority.
- Material conflicts that cannot be resolved confidently must not be silently presented as verified facts.

**Implementation implications:**
- Preserve source timestamps and provenance.
- Compare source authorization and reliability before selecting a value.
- Apply deterministic conflict-resolution rules.
- Keep conflicting evidence available for appropriate review when permitted.

### OD-13 — Saved collection retention

**Decision:**
Keep saved collection identity and user-created collection state unless the household deletes them or a permission, retention, or legal requirement requires removal. Retailer-derived pricing and promotion information in saved snapshots must not persist beyond applicable retention limits unless the source explicitly permits it.

Requirements:
- The household's shared saved collections should persist as user-created data.
- The household may delete its collections.
- Saved deal snapshots must not retain retailer-derived pricing or promotion information beyond the applicable retention limits in OD-20 unless the source explicitly permits it.
- A shorter retailer, contractual, or legal limit takes precedence.
- Removed or expired retailer data must be removed or redacted from affected saved deals.
- Unaffected saved deals should remain available.
- User-created preferences and shopping-list state must be distinguished from retailer-derived source data.

**Implementation implications:**
- Saved snapshots are persistent household data only for permitted user-created content. Retailer-derived price and promotion fields follow OD-20.
- Support individual deal removal and remove or redact expired retailer-derived fields.
- Enforce source-specific removal and retention requirements.
- Do not assume indefinite retention of retailer-derived snapshot data is permitted by every retailer.

### OD-14 — Audit record retention

**Decision:**
Retain minimal records of permission decisions and removal actions, excluding retailer content and prohibited personal data.

Requirements:
- Preserve evidence that authorization decisions and removal actions occurred.
- Avoid storing retailer product content in audit records.
- Avoid prohibited personal information.
- Retain only the minimum information needed for accountability and legally permissible audit purposes.
- Applicable legal and contractual retention requirements take precedence.

**Implementation implications:**
- Keep audit records separate from retailer content.
- Record relevant action type, timestamp, actor reference where permitted, and authorization reference.
- Prevent ordinary application roles from modifying append-only audit history.
- Define an appropriate retention policy for audit records.

### OD-15 — V1 email policy

**Decision:**
No newsletters, email notifications, or automated contributor-style or approval emails in V1.

Requirements:
- No deal notifications by email.
- No weekly newsletter.
- No automated marketing email.
- No automated contributor-style or approval emails.
- Do not introduce email delivery dependencies for V1.

**Implementation implications:**
- Do not implement V1 newsletter jobs or email providers.
- Do not add unnecessary email notification workflows.
- Any future email functionality requires a separate owner decision.

### OD-16 — Single shared household account

**Decision:**
V1 uses one shared household account for private family use. It has one shared login and one shared set of household preferences, retailer location selections, deal collections, and grocery lists. It does not have individual family-member profiles, separate memberships, public registration, public sharing, or public collections.

**Requirements:**
- Use one shared household account and one shared login.
- Share household preferences, selected retailer locations, deal collections, saved collections, and grocery lists.
- Do not add individual family-member accounts, profiles, or membership management.
- Do not add public registration, public access, public sharing, public collections, or public deal pages.
- Do not distribute V1 as a public or commercial multi-user service.
- Keep authentication and authorization. The household still needs secure login and backend access control.
- Retailer data and cross-retailer comparisons remain private to the household.

**Implementation implications:**
- Existing `user` and `user_id` schema concepts map to the single shared household account in V1. `user_profiles` means shared account settings, not a family-member profile.
- Remove public-service, public-registration, and commercial multi-user assumptions from V1 product and launch requirements.
- Do not preserve multi-user complexity merely because it appears in older requirements.

This decision replaces previous multi-user product assumptions.

### OD-17 — User-initiated flyer retrieval and evidence-based review

**Decision:**
V1 may explore user-initiated retrieval of a publicly offered retailer flyer from the retailer's official, publicly accessible page, one source at a time. The workflow separates user-initiated retrieval, AI-assisted inspection and extraction, deterministic validation against the original flyer, and household-private storage and display.

**Requirements:**
- Public accessibility does not automatically establish permission for every form of automated retrieval, extraction, storage, or reuse.
- Do not assume written retailer permission is always mandatory for a single manual, household-initiated retrieval.
- Evaluate each retailer's actual website terms, source restrictions, and technical access conditions accurately.
- Do not invent or misattribute website terms, including terms from similarly named businesses.
- Private household use does not automatically override retailer terms.
- Keep retailer-specific authorization questions explicit and evidence-based.
- Do not implement unattended recurring crawling or scheduled scraping in V1.
- Do not bypass CAPTCHA, login, anti-bot, or other access-control restrictions.
- Do not perform bulk collection.
- The original flyer remains the source of truth. Extracted information must be checked against the source before it is treated as verified.

**Implementation implications:**
- Record source-specific terms and access findings before enabling a retailer source.
- Record the retrieval, extraction, validation, and storage steps separately in evidence and provenance.
- Keep unresolved retailer-specific terms questions explicit instead of applying a universal rule.

### OD-18 — Household location reference area and confirmed stores

**Decision:**
Use the household's 60089 reference area to identify the nearest suitable supported locations. Mariano's uses the Lake Zurich location. Garden Fresh Market and Jewel-Osco use the nearest suitable locations.

**Requirements:**
- Do not silently select a default location.
- The household must review and confirm each selected retailer location.
- Preserve location provenance in retailer data, collection runs, and saved deal records.
- Treat location-specific prices and promotions as local to that store, not universal.

### OD-19 — Initial suggested product catalog and shopping workflow

**Decision:**
Grocery Bunny provides an initial generic catalog of suggested products. The household can select regular purchases, remove irrelevant suggestions, add products not listed, edit preferences, and change selections over time. Generated deals themselves function as the household's shopping list.

**Suggested categories:**
1. Produce.
2. Meat, poultry, and seafood.
3. Dairy and eggs.
4. Bakery and bread.
5. Pantry and cooking essentials.
6. Frozen foods.
7. Snacks and sweets.
8. Beverages.
9. Household essentials.

**Initial catalog examples:** fruit, vegetables, meat, milk, eggs, bread, rice, pasta, snacks, beverages, toilet paper, paper towels, laundry detergent, and dish soap.

**Shopping workflow:**
1. Generate deals across selected retailers.
2. Browse the resulting deal list.
3. Use the deals as the shopping list.
4. Check off products while shopping.

**Requirements:**
- The catalog is a starting suggestion, not a mandatory product restriction.
- Do not require manual transfer of generated deals into a separate grocery list.
- Avoid duplicating the deal list and grocery list as two independent V1 workflows.
- The household has no dietary restrictions. The preference system should still allow future customization.
- The structured initial catalog for the app is maintained in `src/data/productCatalog.js`.

**Remaining detail:** Are there additional household-essential product categories beyond the initial suggested catalog? This remains an owner decision.

### OD-20 — V1 retention schedule

**Decision:**
- Original flyer files: discard after a maximum of 7 days.
- Extracted retailer data: discard after a maximum of 30 days.
- Price observations: retain for no more than 30 days.

**Requirements:**
- All limits are subject to stricter retailer-imposed, contractual, or legal requirements.
- A shorter applicable restriction takes precedence.
- User-created preferences and shopping-list state must be distinguished from retailer-derived source data. Retaining a user preference does not permit retaining original retailer data indefinitely.
- Saved deal snapshots must not preserve retailer-derived pricing or promotion information beyond applicable retention limits unless the source explicitly permits it.
- Removal and redaction must preserve unaffected household data and minimal permitted audit records.

**Implementation implications:**
- Store timestamps needed to enforce each limit.
- Enforce the 7-day flyer and 30-day extracted-data limits separately from price-observation retention.
- Reconcile saved snapshot cleanup with OD-13.

---

## 3. Existing decisions and architecture alignment

These owner decisions must be applied alongside the previously approved Grocery Bunny architecture:

- React + Vite frontend.
- Vercel application hosting and API.
- Neon PostgreSQL database.
- Better Auth authentication.
- Drizzle ORM and migrations.
- Inngest only where durable background coordination is genuinely useful. Do not assume background infrastructure is required for the simple on-demand household workflow.
- Shared normalized retailer catalog and household-specific deal generation.
- On-demand V1 generation.
- Explicit household-selected retailer locations, using the 60089 reference area and household confirmation per OD-18.
- Three approved V1 retailer targets: Mariano's, Garden Fresh Market, and Jewel-Osco. Mariano's uses Lake Zurich; Garden Fresh Market and Jewel-Osco use the nearest suitable supported locations.
- Walmart and Target out of scope; Sam's Club excluded.
- One shared household account for private household use, per OD-16.
- No retailer source may be enabled without an evidence-based source decision under OD-17.
- Initial suggested product catalog and generated-deals-as-shopping-list workflow per OD-19; structured catalog data is in `src/data/productCatalog.js`.
- Original flyers are retained for no more than 7 days; extracted retailer data and price observations are retained for no more than 30 days, subject to stricter limits, per OD-20.

The V1 roadmap in `docs/roadmap.md` preserves the original milestone names and order and applies OD-16 and OD-17.

## 4. Required architecture follow-ups

The following existing architecture areas must reflect these decisions before implementation:

| Architecture area | Required alignment |
|---|---|
| DC3.3 — Authorization | Revocation, removal, audit minimization, and operation-specific permissions |
| DC3.4 — Extraction | AI candidate-only workflow and free-model policy |
| DC3.5 — Validation | Product eligibility, approximate matching, and source conflict resolution |
| DC3.6 — Freshness | Stale-data fallback and promotion expiration |
| DC3.7 — Generation | Ranking weights, approximate-match presentation, and saved snapshot removal |
| DC3.8 — Architecture review | Preserve the approved location, retailer, permission, and single-household decisions |
| DC3.9 — Schema contract | Encode retention, provenance, authorization, and snapshot requirements |
| DC4 — First retailer proof of concept | Test user-initiated flyer retrieval, AI candidate extraction, and deterministic validation under OD-17 |
| DC5 — Database integration | Implement permitted history retention and removal behavior |
| BE1 — Backend | Persist preferences, enforce authorization, and support saved collections |

These follow-ups do not authorize implementation by themselves.

## 5. Unresolved owner decisions

The following matters are not settled by the answers in this document:

The owner specification explicitly marks these three items unresolved and agents must not invent answers:

1. Are there additional household-essential product categories beyond the initial suggested catalog?
2. What is the final approved free-model allowlist?
3. Are any additional retailer-specific access or retention restrictions applicable?

Other unresolved operational and implementation questions remain:

4. Exact removal procedure for backups, derived data, and external caches.
5. Audit record retention duration.
6. Exact presentation of unavailable deals in saved collections.
7. Whether approximate matches are eligible for any non-price recommendation features.
8. How to handle conflicting source values when recency alone cannot resolve the conflict.
9. Exact nearest suitable Garden Fresh Market and Jewel-Osco locations for the 60089 area and the location verification process.
10. Detailed retailer-specific terms, permission questions, and actual source evidence.
11. Method for provisioning and recovering the single shared household account without public registration.

Unresolved decisions must not be filled in by an agent without owner approval.

## 6. Retailer authorization and retrieval review workstream

Garden Fresh Market is the proposed initial retailer proof-of-concept target. Mariano's location scope is the Lake Zurich store; Garden Fresh Market and Jewel-Osco use the nearest suitable supported locations for the household's 60089 reference area, subject to household confirmation.

Evaluate each retailer source one at a time using the actual website terms, source restrictions, technical access conditions, and available evidence. Public accessibility does not independently settle every retrieval, extraction, storage, or reuse question. Private household use does not automatically override retailer terms.

Do not assume written retailer permission is always mandatory for a single manual, household-initiated retrieval. Where terms or evidence leave a question open, record it and seek clarification or permission if needed. Review and explicitly approve any retailer request before it is sent. No authorization should be inferred from silence or public availability.

For each intended activity, check and record the applicable terms or authorization position:

- User-initiated retrieval from an official, publicly accessible page.
- Automated access and refresh only where the evaluated terms and technical conditions allow it; no unattended recurring crawling in V1.
- AI extraction and processing with approved free models only.
- Raw and derived data storage.
- Price-history retention.
- Private household cross-retailer comparison.
- Private household display within Grocery Bunny.
- Saved collection snapshots.
- Retention, deletion, and revocation requirements.

## 7. Change management

These decisions should be treated as the current owner-approved baseline.

If a future product requirement or implementation proposal conflicts with a decision:

1. Identify the conflict.
2. Explain the consequences and alternatives.
3. Obtain explicit owner approval before changing the decision.
4. Update this document and any affected architecture specifications.
5. Preserve the history of material decision changes where practical.

Agents may recommend changes but must not silently override owner decisions. OD-16 replaces earlier multi-user product assumptions; any remaining multi-user wording in older documents must be updated separately. OD-18 through OD-20 record the current household locations, suggested catalog and shopping workflow, and retention schedule. When documents conflict, follow the precedence order in section 1 and identify the conflict.

---

**End of document.**
