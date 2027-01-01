# Grocery Bunny — Owner Design Decisions

**Document:** `docs/architecture/owner-design-decisions.md`  
**Status:** Owner decisions confirmed; implementation and permission details remain subject to the constraints below.  
**Purpose:** Record product, data-governance, AI, ranking, and user-experience decisions made by the Grocery Bunny owner. This document is a reference for DC3, DC4, DC5, DC6, BE1, INT1, and REL1.

---

## 1. Decision authority and precedence

These decisions represent explicit owner choices.

Apply them alongside the approved technical architecture and applicable retailer permissions.

Precedence:

1. Applicable law and contractual obligations.
2. Retailer-specific authorization and restrictions.
3. Confirmed owner decisions in this document.
4. Approved technical architecture and implementation details.
5. Agent recommendations, which do not override owner decisions.

A retailer permission restriction always takes precedence over a more permissive owner decision.

No decision in this document independently grants permission to access, extract, process, store, retain, or display retailer data.

## 2. Confirmed owner decisions

### OD-01 — Historical price retention

**Decision:**
Retain historical price observations for up to 30 days.

Requirements:
- Applies to regular-price and sale-price observations.
- Retention is conditional on explicit retailer permission.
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

**Remaining detail:** The exact boundary of household grocery essentials should be documented before implementation of the final eligibility rules.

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
- Model approval must consider retailer permission for AI processing.
- No retailer material may be sent to a model without the required authorization.

**Implementation implications:**
- Configure free-model routing explicitly.
- Disable automatic paid fallbacks.
- Treat capacity and provider errors as retryable where appropriate.
- Record model and prompt versions for extraction provenance.
- Do not silently switch to paid inference.

**Remaining detail:** The final production model allowlist and approval process must be established before real retailer material is processed.

### OD-09 — Deal ranking

**Decision:**
Use the following ranking weights:

| Factor | Weight |
|---|---:|
| Relevance to user preferences | 60% |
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
Only offer verified, supported retailer locations. Users must explicitly select one location per retailer.

Requirements:
- Users choose their own location for each selected retailer.
- No automatic default location.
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
Keep saved collection snapshots indefinitely unless the user deletes them or a permission or legal requirement requires removal.

Requirements:
- Users' saved collections should persist.
- Users may delete their collections.
- Retailer permission restrictions and legal obligations override indefinite retention.
- Removed retailer data must be removed from affected saved deals.
- Unaffected saved deals should remain available.

**Implementation implications:**
- Saved snapshots are persistent user data.
- Support individual deal removal.
- Enforce source-specific removal requirements.
- Do not assume indefinite retention is permitted by every retailer.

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
No email notifications or newsletters in V1.

Requirements:
- No deal notifications by email.
- No weekly newsletter.
- No automated marketing email.
- Do not introduce email delivery dependencies for V1.

**Implementation implications:**
- Do not implement V1 newsletter jobs or email providers.
- Do not add unnecessary email notification workflows.
- Any future email functionality requires a separate owner decision.

---

## 3. Existing decisions and architecture alignment

These owner decisions must be applied alongside the previously approved Grocery Bunny architecture:

- React + Vite frontend.
- Vercel application hosting and API.
- Neon PostgreSQL database.
- Better Auth authentication.
- Drizzle ORM and migrations.
- Inngest for durable background processing.
- Shared normalized retailer catalog and user-specific deal generation.
- On-demand V1 generation.
- Explicit user-selected retailer locations.
- Three approved V1 retailer targets: Mariano's, Garden Fresh Market, and Jewel-Osco.
- Walmart and Target out of scope; Sam's Club excluded.
- No retailer source may be enabled without explicit authorization.

## 4. Required architecture follow-ups

The following existing architecture areas must reflect these decisions before implementation:

| Architecture area | Required alignment |
|---|---|
| DC3.3 — Authorization | Revocation, removal, audit minimization, and operation-specific permissions |
| DC3.4 — Extraction | AI candidate-only workflow and free-model policy |
| DC3.5 — Validation | Product eligibility, approximate matching, and source conflict resolution |
| DC3.6 — Freshness | Stale-data fallback and promotion expiration |
| DC3.7 — Generation | Ranking weights, approximate-match presentation, and saved snapshot removal |
| DC3.8 — Architecture review | Preserve the approved location, retailer, and permission decisions |
| DC3.9 — Schema contract | Encode retention, provenance, authorization, and snapshot requirements |
| DC4 — First retailer proof of concept | Test authorized extraction and deterministic validation |
| DC5 — Database integration | Implement permitted history retention and removal behavior |
| BE1 — Backend | Persist preferences, enforce authorization, and support saved collections |

These follow-ups do not authorize implementation by themselves.

## 5. Unresolved owner decisions

The following matters are not settled by the answers in this document:

1. Exact retention periods for raw source artifacts, extracted candidates, failed attempts, and temporary processing data.
2. Exact definition and category boundaries for household grocery essentials.
3. Final production allowlist of approved free AI models.
4. Exact removal procedure for backups, derived data, and external caches.
5. Audit record retention duration.
6. Exact presentation of unavailable deals in saved collections.
7. Whether approximate matches are eligible for any non-price recommendation features.
8. How to handle conflicting source values when recency alone cannot resolve the conflict.
9. Retailer-specific supported store lists and location verification process.
10. Detailed permission request terms and actual retailer authorization.

Unresolved decisions must not be filled in by an agent without owner approval.

## 6. Retailer authorization workstream

Garden Fresh Market is the proposed initial retailer permission target.

Before collecting or processing its real promotional material, obtain explicit permission covering the intended activities, including as applicable:

- Source retrieval.
- Automated access and refresh.
- AI extraction and processing.
- Raw and derived data storage.
- Price-history retention.
- Cross-retailer comparison.
- Commercial display within Grocery Bunny.
- Saved collection snapshots.
- Retention, deletion, and revocation requirements.

A public flyer or accessible webpage does not independently authorize these activities.

Permission requests must be reviewed and explicitly approved by the owner before being sent. No retailer authorization should be inferred from silence or public availability.

## 7. Change management

These decisions should be treated as the current owner-approved baseline.

If a future product requirement or implementation proposal conflicts with a decision:

1. Identify the conflict.
2. Explain the consequences and alternatives.
3. Obtain explicit owner approval before changing the decision.
4. Update this document and any affected architecture specifications.
5. Preserve the history of material decision changes where practical.

Agents may recommend changes but must not silently override owner decisions.

---

**End of document.**
