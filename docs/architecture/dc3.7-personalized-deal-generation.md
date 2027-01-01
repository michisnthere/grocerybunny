# DC3.7 — Personalized Deal Generation Architecture

**Status:** Design proposal for owner review. No API, frontend, schema, migration, dependency, deployment, commit, or push was made.

**Date:** 2027-01-01

**Scope:** Complete backend process that turns shared retailer catalog data into a personalized deal collection for an explicit user request. It builds on DC3.1–DC3.6 and replaces the current frontend-only demo generation and browser storage only in a later implementation milestone.

**Labels:**

- **Approved requirement** — set by `AGENTS.md`, DC3.1–DC3.6, or owner direction.
- **Proposed rule** — recommended design for owner review.
- **Open decision** — needs owner approval or a later schema decision.

---

## 1. Basis and current implementation

### 1.1 Documents and code reviewed

- DC3.1 — end-to-end pipeline, personalized generation, saved snapshots, security.
- DC3.2 — target source/location/provenance tables, generation tables, snapshot fields, idempotency.
- DC3.3 — current permission/display/snapshot gates and removal duties.
- DC3.4 — collection/extraction architecture, model boundary, cost stop.
- DC3.5 — validation states, deal qualification, matching rules, catalog writes, ranking baseline.
- DC3.6 — freshness, on-demand collection, Inngest coordination, leases, failure isolation.
- Frontend: `src/deals/dealGenerationService.js`, `dealPricing.js`, `ranking.js`, `dealCollection.js`, `fixtureDeals.js`, `demoCollectionStore.js`, `collectionSnapshot.js`, `savedCollectionsService.js`.
- Frontend pages/components: `DealsPage.jsx`, `DealCollectionPage.jsx`, `DealCard.jsx`, `SavedCollectionsPage.jsx`, `SavedCollectionDetailPage.jsx`, `DashboardPage.jsx`, `PreferencesPage.jsx`, `usePreferences.js`, `preferencesData.js`.
- Database: `src/db/schema/generation.js`, `collections.js`, `catalog.js`, `reference.js`, `users.js`, and migrations `0003`–`0008`.

### 1.2 What exists now (demo frontend behavior)

- `DealsPage` calls `generateDealCollection()` with preferences from browser localStorage and a `scenario` select (`normal`, `empty`, `failure`).
- `generateDealCollection()` shows simulated `GENERATION_STEPS` with delays and ranks local `DEAL_FIXTURES` using existing logic. It makes no network request and is clearly marked demo data.
- The latest result is saved in `sessionStorage` (`demoCollectionStore.js`). Users can press **Save Collection** to copy the displayed fields into `localStorage` (`savedCollectionsService.js`).
- Saved collections are browser-only. They are not tied to accounts or synced across devices. Rename, delete, and detail pages also use localStorage.
- Current preference shape is:
  ```text
  { selectedRetailers: [frontend ids], selectedCategories: [frontend ids],
    productInterests: [{ label, categoryId }] }
  ```
  It has no location field. Selected retailer/category IDs are stored in browser localStorage. The database has `user_selected_retailers` and `user_selected_categories`, but no product-interest table, no complete preferences table, and no per-user location preference.
- Existing `DealCard` reads generic fields such as `id`, `name`, `brand`, `size`, `retailerId`, `retailerName`, `categoryId`, `categoryLabel`, `salePrice`, `regularPrice`, `regularPriceReliable`, `promotion`, `expiresAt`, `imageUrl`, and `ranking`. It already shows a missing/unreliable regular-price message and promotion conditions.
- Existing ranking weights are `relevance 0.6`, `savings 0.25`, `price 0.15`. Savings use only a reliable regular price above sale price; missing/unreliable regular prices produce null savings.
- Existing `generated_collections` and `generated_collection_items` tables can store saved snapshots. They currently have **no ranking columns** and **no saved-vs-preview flag**; DC3.2 adds provenance/location/conditions fields. These are design dependencies identified below; no schema change is made here.

### 1.3 Important current mismatches (must be resolved before frontend replacement)

1. **Retailer scope (resolved in DC3.8 D1; code/seed cleanup pending):** V1 supports Mariano's, Garden Fresh Market, and Jewel-Osco. Walmart and Target are out of scope. Sam's Club is excluded. Current `AGENTS.md`, frontend options, and seed remain wrong until implementation. The backend registry is the authority, not hard-coded frontend options.
2. **Category mismatch (resolved in DC3.8 D3; seed cleanup pending):** canonical slugs are the ten existing frontend IDs plus `seasonal-holiday`. Legacy database slugs map to canonical slugs (`meat`/`seafood` → `meat-seafood`, `dairy` → `dairy-eggs`, `frozen` → `frozen-foods`, `holiday` → `seasonal-holiday`; add `household-essentials`, `personal-care`, `seasonal-holiday`).
3. **No server preferences/location (resolved in DC3.8 D2/D4; implementation pending):** server-side preferences and one explicitly selected active location per retailer are authoritative. The generation request uses server state and does not accept a client preference/location snapshot as authority. Browser preferences require explicit confirmed import into server data. No default location is assigned.
4. **No real background workflow yet:** Inngest is approved but not installed/implemented. DC3.6 defines its workflow contract.
5. **Preview vs save:** current tables can store one immutable snapshot per request, but cannot distinguish a preview snapshot from a user-saved collection. This design recommends a future `saved_at`/state field or equivalent. No schema change is made here.

### 1.4 Core boundary

- The browser never reads Neon directly, never sees secrets, and never chooses `user_id`.
- A generation request is shared collection coordination plus per-user selection/ranking. It does not collect retailer data per user.
- Only accepted, current, permission-allowed promotions with evidence qualify.
- One retailer failing never removes usable results from another retailer.
- Missing facts remain missing. No fake prices, savings, conditions, availability, or comparison claims.
- No scheduled generation, emails, social sharing, or machine-learning recommendations in V1.

---

## 2. Generation request lifecycle

### 2.1 End-to-end flow

```mermaid
flowchart TD
    U[User presses Generate My Deals] --> A[Vercel API: authenticate via Better Auth session]
    A --> B[Load/validate user preferences snapshot + resolve selected retailers]
    B --> C[Resolve location scope per retailer]
    C --> D[Check current source permission + display/snapshot scope]
    D --> E[Evaluate shared catalog freshness per retailer]
    E --> F{Fresh usable catalog?}
    F -- yes --> G[Reuse fresh catalog: using_fresh_catalog]
    F -- no, source allowed --> H[Attach to active run or create queued source run]
    F -- blocked/no source --> I[Mark retailer unavailable with safe reason]
    G --> J[Commit request + request-retailer rows; emit generation/requested]
    H --> J
    I --> J
    J --> K[Inngest generation workflow: independent retailer branches]
    H -.-> L[Inngest collection workflow: shared run]
    L --> M[Catalog accepted writes; run terminal]
    M --> K
    K --> N[Finalize eligible deals, ranking, comparisons; request completed/partial/failed]
    N --> O[Persist immutable generated snapshot if items exist]
    O --> P[Result API: preview + warnings]
    P --> Q{User presses Save Collection}
    Q -- yes --> R[Create/mark saved snapshot from exact preview rows; idempotent]
    Q -- no --> S[Preview remains request-scoped; no saved collection]
```

### 2.2 Authenticated request creation

1. **Authenticate.** API verifies Better Auth session and derives `user_id` from the session. Never accept `userId` from the body/query. Invalid/expired session → 401.
2. **Validate input and idempotency.** Accept the empty/minimal request body and an optional idempotency key header. Do not accept authoritative preferences or locations from the body. Use existing `(user_id, idempotency_key)` unique constraint. A retry with the same key returns the existing request, not a new one. A different body with the same key is a conflict (409) or returns existing with `idempotent: true`; define in API contract.
3. **Load server preferences and locations.**
   - Read the authenticated user's normalized preferences and selected locations from the server-side preference store (DC3.8 D4). Browser localStorage is not authority.
   - Validate selected supported retailers, canonical categories, product interests (max 24 entries, label max 48 characters), and one explicitly selected active authorized location per selected retailer. Reject invalid/out-of-scope values with a field error; do not silently substitute.
   - If there are no selected retailers/categories, return `422 preferences_required`. If a selected retailer has no selected location, return `422 location_required`. If a selected location is inactive, unsupported, or unauthorized, return `422 location_unavailable` / `location_requires_reselection`. Create no request or run.
   - Store the normalized snapshot in `deal_generation_requests.preferences_snapshot`. This fixes eligibility/ranking for the request even if the user changes preferences later.
   - Do not mix browser and database preferences.
4. **Create request rows in one transaction.**
   - Insert `deal_generation_requests` (`queued`, user, normalized preferences snapshot, idempotency).
   - Insert one `deal_generation_request_retailers` row per selected retailer with resolved location. DC3.2 adds `location_id`, `source_id`, `authorization_id`, `unavailable_reason`.
   - Do not call a retailer from the API request. Do not let API runtime handle long collection.
5. **Return 202** with request ID and initial status; the frontend polls status.

### 2.3 Selected retailer and location resolution

- Supported retailer list comes from the backend registry and current scope (DC3.8 D1), not the old demo fixture options.
- V1 uses **one explicitly user-selected location per retailer** from `user_selected_locations` (DC3.8 D2). Never use a default location fallback.
- No selected location → `422 location_required` before request creation. Retailer has no supported location → option unavailable with `no_supported_location`; preference save returns `location_unavailable`. Selected location inactive/unsupported/unauthorized → `422 location_unavailable` with `location_requires_reselection`; no run. Do not silently switch stores.
- Location must be covered by the selected source authorization and current permission scope. Store the selected location on the request-retailer row and copy location identity plus location name/address snapshot into every generated item/snapshot.
- Store-specific promotions only qualify for their store. Never assign a store-only deal to another location.
- When the user changes a selected location, future requests use the new location. Existing requests and saved snapshots keep their recorded location. Multiple stores per user per retailer remain a future extension.

### 2.4 Catalog freshness evaluation and collection coordination

Follow DC3.6:

- For each retailer branch, evaluate current permission, source publication validity, last successful retrieval, catalog TTL, promotion dates, and active runs.
- **Fresh usable catalog** → set branch `using_fresh_catalog`, link latest usable run/source/authorization and `data_as_of`. No collection run.
- **Missing/stale/expired and retrieval allowed** → select one eligible source by approved priority for that retailer and location set (DC3.8 D5). In one transaction attach to the active retailer run if it covers the selected location or insert one queued run plus run-location rows. Catch the retailer active-unique conflict and attach instead. If a queued active run lacks the location and its source covers it, add the location before claiming. If a running active run lacks the location, do not attach or create a second run; mark the branch `unavailable` with `collection_busy_other_location`. Set `waiting_for_collection` only when attached; emit deterministic collection event after commit.
- **Stale/expired with refresh failed and no usable fresh data** → default branch `unavailable` with `stale_data` (or run failure); old catalog preserved, not shown as verified. Flagged stale fallback remains open decision 2 from DC3.6.
- **Permission blocked, source disabled, no approved source, unsupported retailer** → branch `unavailable`/`skipped`; no run. Do not bypass or call another host/adapter.
- Do not create collection work for a fresh branch just because category filters match zero items. Reuse fresh data and return a usable empty branch.

### 2.5 Per-retailer outcomes and request finalization

The generation workflow runs one independent branch per request-retailer (DC3.6).

| Branch outcome | Request-retailer status | Usable data? |
| --- | --- | --- |
| Fresh shared data reused | `using_fresh_catalog` | Yes. |
| Attached run succeeded/partial with accepted current data | `collected` | Yes for available scope; partial run adds warning. |
| Permission/source/location unavailable | `unavailable`/`skipped` | No. |
| Refresh failed/timed out, no fresh data | `failed` (or `unavailable` with `stale_data`) | No. |
| Waiting beyond generation deadline | `failed` with `collection_timeout` | No. |

**Request status rules** (existing values):

- `queued` → `waiting_for_catalog` if any branch waits for a collection run; `processing` while generation/ranking runs.
- `completed`: every selected retailer branch produced usable data (even if a branch has zero deals after filters).
- `partial`: at least one usable branch and at least one branch failed/unavailable/skipped/stale-blocked.
- `failed`: no branch produced usable data.
- `cancelled`: user/operator cancellation if later supported (no cancel API in V1 contract unless decided).
- Terminal status always has `completed_at`. Warnings carry safe codes/messages; never raw errors.

### 2.6 Final collection creation

- When all branches settle, eligibility and ranking run against the shared catalog with current permission/location/freshness filters. Never trust stale in-memory data for final display.
- Build the final ordered item list, per-item conditions, savings reliability, comparison metadata, ranking details, warnings, and `data_as_of`.
- Create the immutable generated snapshot in `generated_collections`/`generated_collection_items` when there is at least one item (see section 6 and schema dependency for preview vs saved).
- Empty completed/partial results return `items: []` with `emptyReason` and warnings; they do not create fake deals. Save is disabled/refused for an empty collection.
- Preview/result access is owner-only. Generation is deterministic for a fixed request snapshot, catalog data, permissions, and ranking version.

---

## 3. Deal eligibility rules

Eligibility is deterministic and runs before ranking. A deal must pass **all** required gates. No gate may be relaxed by a model, popularity, or confidence score.

### 3.1 Hard eligibility gates

1. **Request scope:** listing retailer and location match this request branch; listing category maps to a selected category; selected retailer is in scope; currency is USD.
2. **Permission and display:** current approved authorization for the source/location allows display/derived use at query/finalization time. If permission expired/revoked/suspended, exclude immediately.
3. **Freshness and validity:** source/location is Fresh or usable Partial scope (DC3.6); promotion is accepted, not superseded/unavailable, and current at finalization time: `valid_from <= now` (or null) and `valid_until > now` (or null with live-current basis). Expired or stale offers are excluded. Future offers are excluded until start.
4. **Promotion validation:** promotion/candidate passed DC3.5 validation as `accepted`; it has evidence; at least one real sale benefit; catalog rows were written with provenance. `pending`, `unverified`, and `rejected` candidates are excluded. Unverified/withheld product-listing identity conflicts are excluded.
5. **On sale:** the promotion has a current sale benefit (sale price below regular, explicit promotion price, multi-buy/bundle, BOGO, percent/amount discount, member/coupon price) and a **deterministic numeric effective sale price for at least one purchase unit** for V1 card/ranking. Regular-price-only listings are excluded. A sale with no regular price is still on sale and eligible (without savings).
6. **Condition completeness:** required membership, coupon, quantity, multi-buy, BOGO, minimum purchase, store-only, or limit conditions are present and preserved. If a price depends on a missing/ambiguous condition, exclude it (`condition_incomplete`) instead of showing a universal price.
7. **Price/savings reliability:** sale/effective price is valid numeric; regular price is used only when `regularPriceReliable = true`, comparable, and greater than effective price. Missing/unreliable regular price leaves regular/savings null; it is not fabricated.
8. **Package/unit reliability:** package price can be shown without size; unit price and unit-price comparisons require reliable size/unit. Do not infer package size/unit.
9. **Lifecycle/active listing:** listing is active for the location; no current removal/hide state; promotion not duplicated/conflicting for the selected primary offer.

### 3.2 Treatment of specific cases

| Case | Eligibility | Display / ranking treatment |
| --- | --- | --- |
| **Missing regular price** | Eligible if sale is valid and numeric. | `regularPrice = null`, `regularPriceReliable = false`, savings null, savings score 0. Never show “verified savings”; card may show sale price only. |
| **Unreliable regular price** | Eligible sale; unreliable regular not used for savings. | Same as missing for savings/comparison; no regular-price strike-through or percent claim. |
| **Membership-only offer** | Eligible if explicit member/loyalty price, valid dates, conditions, evidence, numeric effective price. | `membershipRequired = true`, condition text preserved. Never shown as universal price or universal verified savings. Savings score uses conditional factor (section 4); comparison separated by condition class. |
| **Coupon offer** | Eligible if coupon requirement is explicit and numeric price exists (coupon price or coupon-adjusted price with complete terms/code if required). | Preserve coupon code (if printed) and condition. No invented code; no universal price. No code required condition must say so. Conditional ranking factor; separated comparison. |
| **BOGO** | Eligible only when complete terms/evidence and a deterministic numeric effective price can be derived under explicit terms (for example buy one get one free with reliable comparable regular price → effective half price per item). Otherwise excluded from V1 ranked cards (`no_verified_numeric_price`). | Preserve buy/get quantities, equal/lower-value terms, limits. Conditional ranking factor; no misleading 50% claim when terms are unclear. |
| **Multi-buy** | Eligible when bundle total, `buyQuantity`/`minQuantity`, conditions, and evidence are complete. | `salePrice` = effective per-item price only for rank/display with condition visibly attached; `bundlePrice`/`buyQuantity` preserved. Never show bundle total as one-package price. Conditional factor; comparisons require matching bundle/condition class. |
| **Minimum quantity / minimum subtotal / purchase limit** | Eligible only if condition text and required fields are preserved; min quantity for multi-buy matches bundle. Limit is not a minimum purchase. | Condition shown. Do not remove condition to qualify. A missing required quantity excludes the offer. |
| **Store-specific promotion** | Eligible only at its explicit location and covered store; request location must match. | No cross-store assignment; no national default guess. |
| **Expired promotion** | Excluded (`expired_offer`). | Never displayed as current; retained in history/snapshots from earlier generation only. |
| **Stale catalog / stale offer** | Excluded from verified generation by default when branch is stale or refresh failed (DC3.6). | Warning and branch unavailable `stale_data`; old catalog preserved. Flagged-stale fallback is an open decision; if approved, never show verified savings. |
| **Unverified/rejected candidate** | Excluded from generated deals. | No display; unverified never presented as verified offer. |
| **Unverified/pending product match** | Single-retailer offer may be eligible if the offer itself is accepted and identity evidence is valid. | Display as an unmatched/independent retailer offer. **Excluded from cross-retailer comparison**; never claimed equivalent. If listing has an identity conflict/unverified data, exclude the offer. |
| **Non-USD currency / unsupported payment context** | Excluded (V1 USD only). | No FX conversion. |
| **Prohibited/out-of-scope item** | Excluded if permission/policy prohibits it (DC3.5 open decision). | No display. |
| **Duplicate offers on one listing** | Group by listing before building cards. | V1 selects one primary offer deterministically (section 3.3); other offers are not averaged or shown as the same card. |

### 3.3 One primary offer per listing

A listing can have a universal sale and a member/coupon/multi-buy offer. To avoid duplicate cards and misleading price selection:

1. Filter eligible offers per listing.
2. Prefer a universal, non-member offer over a member-only offer. Never let a member price replace a universal price.
3. Within the same membership class, prefer the lowest verified numeric effective per-item price for which all conditions are known. If prices tie, prefer fewer conditions (simple sale over coupon/multi-buy/BOGO), then higher reliable savings, then newest observed offer, then stable promotion ID.
4. Only if no universal offer exists may a member/coupon-only offer be the primary card; it must show the condition.
5. Secondary offers are withheld from the primary collection in V1. Showing them as extra badges/cards is an open decision.

---

## 4. Personalized ranking

### 4.1 Formula and weights

Use the existing product direction and frontend baseline weights:

```text
score = 0.60 * relevance
      + 0.25 * savingsScore
      + 0.15 * priceScore
```

- Relevance has the greatest single weight (0.60 > 0.25 and 0.15).
- The three components are normalized to `[0, 1]`.
- Final score is rounded to 4 decimal places. Store both final score and component values in the snapshot/result ranking object.
- No machine-learning model, click tracking, collaborative filtering, or learned weights in V1.

#### Relevance

```text
retailerMatch = 1 if listing retailer is selected, else 0
categoryMatch = 1 if listing category is selected, else 0
interestMatch = 1 if at least one saved product interest in the same category
                matches the listing text, else 0

relevance = 0.25 * retailerMatch + 0.30 * categoryMatch + 0.45 * interestMatch
```

- Eligibility already filters to selected retailers/categories, so eligible deals normally have `relevance = 0.55` without an interest match and `1.00` with one.
- `matchedInterests` lists the saved labels that matched; matching is deterministic and case-insensitive, using normalized whole word/phrase boundaries in normalized listing title and brand. Do not use raw substring matching that matches “tea” inside “steak”. Do not stem or guess synonyms without a reviewed mapping table.
- Category must match the interest’s category; an interest in Produce cannot boost a Pantry item.
- If the user saved no product interests, interestMatch is 0 for all; all equally scoped deals retain the same base relevance. Do not invent interests from history in V1.

#### Savings

```text
if regularPriceReliable == false or regularPrice == null:
  savingsScore = 0; savingsAmount = null; savingsPercent = null

else:
  rate = (regularPrice - effectivePrice) / regularPrice
  rawSavingsScore = min(1, rate / 0.50)      # 50% off or more = full raw score
  conditionFactor = 1.00 for a simple universal sale with no required
                    membership/coupon/quantity/multi-buy/BOGO condition
                  = 0.50 for a conditional offer (member, coupon, multi-buy,
                    BOGO, minimum quantity/subtotal, or other restriction)
  savingsScore = rawSavingsScore * conditionFactor
```

- Only use a reliable, comparable regular price for the **same listing/package/basis and conditions**. Never use MSRP, median, another size, or an invented regular price.
- `effectivePrice` is the verified numeric price used for one package/unit; for multi-buy it is the effective per-item price derived from bundle total ÷ buy quantity **only when the bundle condition is shown**.
- Conditional offers get at most half of their raw savings score. This stops a member-only or quantity-required headline from unfairly outranking a universal verified sale, while still recognizing a real conditional saving.
- Missing/unreliable savings score 0, not a neutral bonus. `savingsAmount` and `savingsPercent` remain null and are not displayed as verified.
- For multi-buy, compute savings against comparable regular price × quantity using the same per-item rate; show bundle terms and per-item effective price. For BOGO/coupon with derived price, only score when the derivation is deterministic and all terms are present.

#### Price

```text
eligible numericPrices = effectivePrice for eligible items with a verified numeric price
minPrice = min(numericPrices)
maxPrice = max(numericPrices)

if only one numeric price or maxPrice == minPrice: priceScore = 1
else: priceScore = (maxPrice - effectivePrice) / (maxPrice - minPrice)
```

- Price score uses the same verified effective per-item price used for ranking/display, never a bundle total against single-item prices.
- Items without a deterministic numeric effective price are excluded from V1 ranked collections (BOGO/coupon with no numeric price), so missing-price behavior is exclusion rather than a fake score.
- Min-max scoring is relative to the eligible set in this request. It is a request-local ranking signal, not a market-wide claim. Very large outliers can compress normal prices; that is accepted in V1 (open decision if a robust transform is needed).

### 4.2 Tie-breaking

Sort by:

1. Higher total `score`.
2. Higher `relevance`.
3. Higher `savingsScore` (and then higher reliable savings amount, if present).
4. Lower verified numeric `effectivePrice`.
5. Normalized product name (ascending, locale-stable comparison).
6. Stable promotion/listing ID (ascending) for deterministic output.

Missing savings never wins a savings tie-break; missing price never wins a price tie-break. Final rank is 1-based index after sorting and is stored in the snapshot/result.

### 4.3 Worked examples (synthetic)

All examples use weights 0.60/0.25/0.15 and a request selecting Mariano's and Produce. Numeric values are illustrative only.

**Example A — interest match versus no interest match**

| Deal | Effective price | Regular price | Interest | Relevance | Savings raw | Factor | SavingsScore | PriceScore | Final score | Rank |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A: Organic Strawberries, 16 oz, simple sale | $2.99 | $4.49 reliable | “Berries” matches | `0.25+0.30+0.45=1.00` | `(1.50/4.49)/0.50=0.6681` | 1.0 | 0.6681 | 0 (higher price) | `0.6000+0.1670+0=0.7670` | 1 |
| B: Bagged Salad, 5 oz, simple sale | $2.49 | $3.49 reliable | No | `0.25+0.30=0.55` | `(1.00/3.49)/0.50=0.5731` | 1.0 | 0.5731 | 1 (lower price) | `0.3300+0.1433+0.1500=0.6233` | 2 |

**Example B — no regular price**

Deal D: “Strawberries” sale $2.49, no regular price, interest matches. Relevance 1.00, savingsScore 0.00, priceScore 1.00 (lowest price).

```text
score = 0.60*1.00 + 0.25*0.00 + 0.15*1.00 = 0.7500
```

It does not get fake savings; it can still rank above a low-relevance/no-saving deal, below A in the mixed set if its total is lower. No strike-through or % savings is shown.

**Example C — conditional member offer**

Deal C: Member-only strawberries at $1.99, reliable regular $3.99, interest matches, no universal offer for that listing. Relevance 1.00; savings rate `(2.00/3.99)=0.5013`, raw capped at 1.00, conditional factor 0.50 → savingsScore 0.50. Against A/B above, priceScore = 1 (lowest $1.99).

```text
score = 0.60*1.00 + 0.25*0.50 + 0.15*1.00 = 0.8750
```

The card must show `Membership required` and the member condition. Without the conditional factor the score would be 1.0000; the factor prevents full universal-sale credit for a restricted offer.

**Example D — multi-buy with preserved condition**

Deal E: “4 for $5” berries, regular $1.99 each reliable, buyQuantity 4, minQuantity 4. Effective per-item price = $1.25. Interest matches; relevance 1.00; savings rate `(0.74/1.99)=0.3719`; raw `0.7437`; conditional factor 0.50 → savingsScore 0.3719; lowest price → priceScore 1.

```text
score = 0.60*1.00 + 0.25*0.3719 + 0.15*1.00 = 0.8430
```

Display shows both the bundle condition (“4 for $5”) and the effective $1.25/item; `bundlePrice = 5.00` and `buyQuantity = 4` are preserved. It is not treated as a single-package $1.25 sale.

**Example E — tie-break**

If two items both score 0.7000, the one with relevance 1.00 ranks ahead of relevance 0.55; if relevance ties, reliable savings score/amount breaks the tie; then lower verified effective price, then name, then stable ID. Missing savings never breaks a tie in its favor.

---

---

## 5. Retailer and product comparisons

### 5.1 When offers are comparable

A generated collection can include comparison metadata only when **all** of these are true:

1. **Confirmed product match:** every compared listing has `match_status = 'confirmed'` and the same `canonical_product_id` (DC3.5). GTIN-confirmed or manually confirmed only. `unmatched` and `candidate` listings are never compared as equivalent. Unverified identity conflicts are excluded.
2. **Eligible current offers:** both offers pass section 3 eligibility at finalization time (accepted, current, fresh, permitted, complete conditions). Expired/stale/unverified offers do not enter comparisons.
3. **Different retailers:** comparisons are cross-retailer at the request's resolved locations. Do not label one store’s offers as cross-retailer equivalents. Same-retailer duplicate listings are deduped by matching rules; V1 uses one location per retailer branch.
4. **Reliable unit/size information:** both listings have `size_reliable = true` with compatible dimensions for any size-based comparison. Unit price requires reliable size/unit and a supported price basis. Complex multipacks, unknown sizes, count-vs-weight, fl oz-vs-oz, or per-measure prices without a valid basis cannot be compared.
5. **Comparable price basis:** either both are the same package size/unit and both prices apply to that package, or both have a valid unit-price basis for the same measure (for example both are price per ounce after exact conversion). Never compare a package total with another size’s package total as if they were equivalent.
6. **Compatible conditions:** offers must have the same condition class and materially compatible terms (section 5.3). A member-only or coupon price is never compared as a lower universal price.

If any condition fails, the item stays eligible as a standalone deal but has `comparison.eligible = false` with a safe reason. Do not show “lowest verified price” for it.

### 5.2 Comparison basis and unit price

| Case | Allowed comparison | Result basis |
| --- | --- | --- |
| Confirmed equivalent, reliable sizes equal after exact unit conversion (`1 lb = 16 oz`) | Compare effective package prices. | `package` |
| Confirmed equivalent, reliable sizes differ but same dimension and unit-price basis is valid (for example 16 oz vs 24 oz, both price per oz) | Compare exact unit prices after conversion. Do not compare package totals. | `unit_price` |
| Confirmed equivalent, reliable sizes differ and unit basis is not valid/approved | No comparison. | — |
| One or both sizes missing/unreliable, multipack, or different dimensions | No comparison. | — |
| Price is per-measure (`$1.99/lb`) without an approved price-basis field | No comparison (DC3.5 open decision). | — |
| Same package size, but conditions differ (member vs universal, coupon vs no coupon) | No direct lowest comparison; keep both conditions. | — |
| Multi-buy vs simple sale | No direct comparison. | — |
| Multi-buy vs multi-buy with compatible quantity and confirmed equivalent product | Compare effective per-item price only if quantity structure/conditions are compatible and preserved. | `package` or unit basis after explicit condition agreement |
| BOGO with deterministic effective price vs another BOGO with compatible terms | Compare only if exact condition class/terms are compatible; otherwise no comparison. | — |

Unit-price arithmetic uses DC3.5 canonical units and exact conversion. Unit price is display/comparison metadata only; it does not replace the package/sale price or create verified savings by itself.

### 5.3 Condition classes and lowest-price claims

Define condition classes:

- `universal`: no membership, coupon, quantity, or bundle requirement (a plain limit like “while supplies last” may still be shown; it does not make a member/coupon price).
- `member`: membership/loyalty/account required.
- `coupon`: coupon/code required or coupon-linked.
- `multi_buy` / `bogo`: quantity/bundle/free-item condition.
- `other_conditional`: a restriction not covered above; preserve text and usually exclude from direct comparison unless both sides have identical compatible terms.

Comparison rules:

- Compare only within the same condition class. A universal offer’s lowest price is computed among universal offers only; a member lowest price among member offers only; a coupon lowest among compatible coupon offers; a multi-buy lowest among compatible multi-buy offers.
- Preserve and return the condition label with every comparison. Never display a member/coupon/multi-buy price as a universal “lowest price at [store]” without its condition.
- When condition terms differ materially (for example different coupon requirements, different bundle quantities, equal-value vs lower-value BOGO, minimum subtotal differences), do not declare a lowest price. Show the offers separately with their conditions or no lowest badge.
- A “lowest verified price” claim requires at least two comparable confirmed offers from different retailers. If only one offer exists in the group, do not claim lowest; show it as a single offer.
- Ties: every tied lowest offer gets `isLowestVerifiedPrice = true`; do not choose an arbitrary winner. Note the condition basis in the comparison note.

### 5.4 Comparison result shape (proposed)

```text
comparison: {
  eligible: boolean,
  reason?: 'unconfirmed_match' | 'size_unreliable' | 'size_mismatch' | 'unit_basis_unavailable'
         | 'condition_mismatch' | 'not_enough_comparable_offers' | 'not_comparable',
  groupKey?: string,          # canonicalProductId + comparison basis + condition class
  basis?: 'package' | 'unit_price',
  conditionClass?: string,
  comparedRetailers?: [slug],
  lowestVerifiedPrice?: number | null,
  lowestPriceUnit?: 'package' | 'unit_price_unit',
  isLowestVerifiedPrice?: boolean | null,
  note?: string              # short safe label, no raw evidence
}
```

- `groupKey` must be deterministic and must not include volatile timestamps. Do not expose secret evidence.
- Store comparison metadata in the snapshot alongside ranking (section 6). A comparison claim is a point-in-time result of this request, not a permanent market claim.
- V1 can include this metadata in the result/snapshot and optionally show a “lowest verified price” badge when the frontend supports it. Building an advanced side-by-side comparison page or alerts is V2 (section 10).

---

## 6. Collection snapshots

### 6.1 Existing tables and schema dependency

Use the existing generation snapshot tables:

- `generated_collections` — one generated collection per request (`UNIQUE (request_id)`), name, user/request ownership, preferences snapshot, status `ready`/`partial`, warnings, `data_as_of`, `item_count`, `generated_at`.
- `generated_collection_items` — immutable display rows with listing/promotion/canonical identity, product/title/brand/category/size fields, retailer/location, regular/promo/effective/unit prices, currency, promotion type/conditions/details, validity, observed/data-as-of, DC3.2 provenance and attribution/disclaimer fields.

**Schema dependency identified (no schema change in DC3.7):** current `generated_collections` has no field that distinguishes an unsaved generated preview snapshot from a user-saved collection. Recommended future change in the snapshot schema review: add nullable `saved_at` (or a `state` field) to `generated_collections`; `GET /api/collections` lists only rows with `saved_at IS NOT NULL`. Without this field, the backend cannot both keep an exact preview snapshot and list only user-saved collections. Do not silently show every generated preview in Saved Collections.

**Ranking storage dependency:** `generated_collection_items` has no dedicated ranking columns. Recommended future columns: `ranking jsonb` (and optionally `comparison jsonb`). Until a schema decision adds them, the design can store bounded snapshot metadata under `promotion_details` using a versioned key (`snapshotMeta` with ranking/comparison). This reuse is compatible with existing tables but less clean; the owner should choose in the snapshot schema review.

### 6.2 When the snapshot is created

1. Only after the generation request is terminal with usable data and ranking is complete.
2. Build the exact display rows and ranking once in the finalization step, then copy them in one transaction.
3. If `items.length > 0`, create one `generated_collections` row with status `ready` (completed request) or `partial` (partial request), copy preferences/warnings/`data_as_of`, and insert `generated_collection_items` in displayed order. If `saved_at` exists, set null for preview; Save sets it later. If items are empty, do not create a fake collection; status/empty reason is returned from the request.
4. A request retry/finalization conflict reloads the existing snapshot; never inserts a second one for the same request.
5. Saving sets `saved_at`/name only. It does not recompute prices, conditions, eligibility, or ranking. Renaming changes only the collection name.

### 6.3 Snapshot fields

| Requirement | Snapshot storage |
| --- | --- |
| **Product identity** | `canonical_product_id` (nullable until confirmed), `retailer_listing_id`, `promotion_id`, copied product name, brand, category, size quantity/unit/reliability, GTIN/location context where permitted. Display values are copied; no live join needed. |
| **Retailer and location** | `retailer_id`, copied retailer name; DC3.2 `location_id`/`location_name`, `source_id`/`source_name`, `authorization_id`/version; copied attribution/disclaimer. Store-specific offers stay scoped to their location. |
| **Sale price** | `promo_price`, `effective_price`, `currency`; preserve bundle price/buy quantity in `promotion_details`; copy the exact numeric price shown. |
| **Regular price when reliable** | `regular_price` only when reliable/comparable; `regular_price_reliable` copied. When unreliable/missing, `regular_price = null`, `regular_price_reliable = false`, no strike-through/savings. |
| **Promotion conditions** | Promotion type, `promotion_conditions_text`, membership/coupon/quantity/buy/get/min/minSubtotal fields, validity text; `promotion_details` versioned JSON keeps structured conditions, bundle details, and comparison context. |
| **Expiration** | `valid_from`, `valid_until`, validity text, observed time, `data_as_of`, source retrieval time. Snapshot keeps original dates; does not extend them when catalog changes. |
| **Provenance** | DC3.2 fields: source/authorization/artifact/page/page number/extraction attempt/candidate/listing/promotion IDs, source retrieval time, attribution, disclaimer. No raw flyer/JSON/prompt in snapshot. Permission removal/redaction follows DC3.3. |
| **Ranking and relevance** | Store `ranking` object with formula version, score, relevance, retailer/category/interest components, savings score/amount/percent/conditional flag, price score, matched interests, and 1-based rank. Use future `ranking jsonb` or versioned `promotion_details.snapshotMeta.ranking` as above. Row order/rank also reflects display order. |
| **Preferences and warnings** | `preferences_snapshot` copied on collection; warnings copied; collection status `ready`/`partial`; item count. |

### 6.4 Immutability, saving, and retrieval

- A saved snapshot is a historical record of what was shown at generation time. Later catalog refreshes, price changes, expirations, or match changes do not rewrite it.
- Save is idempotent per request (`UNIQUE (request_id)`). Repeated Save returns the existing saved collection. Empty results cannot be saved (`empty_collection`). Partial requests with at least one usable item may be saved with warnings.
- Save re-checks current permission/display/snapshot flags and removal state. If a source no longer allows snapshots or was revoked, omit/redact its items under DC3.3; if no items remain, refuse with a safe error. Never save unauthorized data.
- Owners can rename (name only) or delete their saved collection. Rename must not change display fields; prices/conditions/terms remain immutable. Deletion is owner-scoped and cascades snapshot items.
- Legacy browser demo collections in localStorage are not silently uploaded, converted, or merged with account collections (DC3.8 D4). They reference demo fixtures and are not valid catalog snapshots. Do not promise preservation. Until an owner UX decision, keep them separate locally with a notice or let the user delete them. This is separate from preference import.

---

## 7. Backend API contract proposal

All endpoints are Vercel Node.js functions behind the same site origin under `/api`. Use Better Auth session cookies; derive `user_id` only from the verified session. Return JSON; user-specific responses use `Cache-Control: no-store`. Failures use a stable envelope:

```json
{ "error": { "code": "request_not_found", "message": "Safe user-facing message", "fields": [] } }
```

Do not include stack traces, SQL, retailer credentials, raw evidence, or internal exception text.

### 7.0 Server-side preferences and browser import

- `GET /api/preferences` — authenticated; returns selected retailers, canonical categories, product interests, selected locations, and initialization state.
- `PUT /api/preferences` — authenticated; replaces the complete preference set and locations in one database transaction. Requires one active authorized selected location per selected retailer. Returns `422 preferences_required` / `location_required` / `location_unavailable` with safe field errors; supports `Idempotency-Key`. The whole replacement commits or rolls back. A location or validation error for one retailer saves nothing and changes no rows for any retailer.
- `POST /api/preferences/import` — authenticated, explicit browser-migration import after user confirmation. Atomic, validated, idempotent; never overwrites initialized server preferences without explicit replace intent; no default location assignment. The whole import commits or rolls back; on failure existing server preferences and client browser data stay unchanged. See DC3.8 D4.
- Generation requests read server preferences and locations; they do not accept a preference/location body as authority.

### 7.1 Catalog metadata (supports frontend options)

`GET /api/catalog/options` (authenticated or public non-personal metadata)

Returns supported, in-scope retailers, canonical categories, and available locations from the backend registry so the frontend stops hard-coding demo lists:

```json
{
  "retailers": [
    { "slug": "marianos", "name": "Mariano's", "isAvailable": true, "tone": "sage",
      "locations": [{ "id": "uuid", "name": "Buffalo Grove", "isAvailable": true }],
      "unavailableReason": null }
  ],
  "categories": [{ "slug": "produce", "name": "Produce" }, { "slug": "seasonal-holiday", "name": "Seasonal and holiday" }],
  "ranking": { "version": "v1", "weights": { "relevance": 0.6, "savings": 0.25, "price": 0.15 } }
}
```

- Supported V1 retailer slugs are `marianos`, `garden-fresh`, and `jewel-osco` (DC3.8 D1). Do not return out-of-scope retailers as selectable.
- `isAvailable` reflects current in-scope/permission/location availability. A retailer with no supported location returns `isAvailable: false` and `unavailableReason: "no_supported_location"`. Do not expose sensitive permission details.
- Locations are the active authorized locations for that retailer. The frontend must require the user to select one explicitly; no `defaultLocation` fallback exists.
- If no retailer has permission, list in-scope retailers with availability false. Never claim live offers when none exist.

### 7.2 Create generation request

`POST /api/deal-generation/requests`

Headers: `Content-Type: application/json`; optional `Idempotency-Key: <uuid>` (server also stores a generated key if omitted; recommended for retry safety).

Request body is empty (`{}`) or contains only non-preference request options defined by the API contract. Preferences and locations are loaded from the authenticated server-side store (DC3.8 D2/D4).

- Server validates server preference state before creating the request: selected supported retailers, canonical categories, product interests, and one explicitly selected active authorized location per selected retailer. Reject invalid/out-of-scope values; do not silently substitute.
- Missing retailers/categories → `422 preferences_required`. Missing location → `422 location_required`. Inactive/unsupported/unauthorized location → `422 location_unavailable` (with `location_requires_reselection` when applicable).
- Server stores the normalized `preferences_snapshot` and selected locations for request traceability. A client-supplied preference or location object is ignored or rejected, not trusted. Limits: at most 24 product interests, each label ≤ 48 characters after normalization.

Success `202 Accepted`:

```json
{
  "requestId": "uuid",
  "status": "queued",
  "createdAt": "ISO timestamp",
  "requestRetailers": [
    { "retailerSlug": "marianos", "retailerName": "Mariano's",
      "location": { "id": "uuid", "name": "Buffalo Grove" },
      "status": "waiting_for_collection", "unavailableReason": null }
  ],
  "pollAfterMs": 1000
}
```

Idempotent retry with the same key returns the existing request (`200` or `202`, `idempotent: true`) without duplicate rows/work. Same key with different body/preferences → `409 idempotency_conflict`.

### 7.3 Poll request status

`GET /api/deal-generation/requests/:requestId`

Owner only. Return `404` for unknown or another user’s ID (do not reveal existence). Response:

```json
{
  "requestId": "uuid",
  "status": "waiting_for_catalog | processing | completed | partial | failed | cancelled",
  "createdAt": "ISO", "startedAt": "ISO|null", "completedAt": "ISO|null",
  "dataAsOf": "ISO|null",
  "progress": { "resolvedRetailers": 1, "totalRetailers": 2, "percent": 50 },
  "requestRetailers": [
    { "retailerSlug": "garden-fresh", "retailerName": "Garden Fresh Market",
      "location": { "id": "uuid", "name": "Buffalo Grove" },
      "status": "using_fresh_catalog | waiting_for_collection | collected | failed | skipped | unavailable",
      "unavailableReason": null,
      "dataAsOf": "ISO|null",
      "warning": null }
  ],
  "warnings": [
    { "code": "retailer_unavailable", "retailerSlug": "jewel-osco", "message": "Jewel-Osco is not available right now." }
  ],
  "resultAvailable": false,
  "savedCollectionId": null
}
```

- Progress percent is a simple completed-branch fraction, not a fake time-based bar. Do not invent phase timings.
- Poll with backoff (for example 1s, 2s, 5s, 10s; cap at 10–15s), stop on terminal status, handle 401/429/5xx with bounded retry and user-safe state.
- No raw run/model errors. Use stable warning codes.

### 7.4 Get generation result/preview

`GET /api/deal-generation/requests/:requestId/result`

Owner only. If request is not terminal → `202` with `{ status }` (or status document). Terminal response `200`:

```json
{
  "requestId": "uuid",
  "status": "completed | partial | failed",
  "generatedAt": "ISO",
  "dataAsOf": "ISO|null",
  "preferences": { "selectedRetailers": ["marianos"], "selectedCategories": ["produce"], "productInterests": [] },
  "items": [],
  "emptyReason": null,
  "warnings": [],
  "comparisonSummary": null,
  "savedCollectionId": null
}
```

- `emptyReason` values: `no_matching_deals` (usable branches but zero eligible matches), `all_retailers_unavailable`, `all_results_stale`, `no_permission`, `no_active_location`, or null when items exist.
- `items` are in final ranked order; each item includes rank. `savedCollectionId` appears after Save.
- Items are the exact persisted preview snapshot rows for the request (items.length > 0). If no items, return an empty array with reason; do not fabricate items.

#### Item shape (DealCard-compatible plus backend fields)

```json
{
  "id": "promotion-uuid-or-stable-item-id",
  "rank": 1,
  "listingId": "uuid",
  "promotionId": "uuid",
  "canonicalProductId": "uuid-or-null",
  "name": "Organic Strawberries",
  "brand": "Brand or null",
  "size": "16 oz or null",
  "retailerId": "marianos",
  "retailerName": "Mariano's",
  "retailerTone": "sage",
  "location": { "id": "uuid", "name": "Buffalo Grove" },
  "categoryId": "produce",
  "categoryLabel": "Produce",
  "categoryIcon": "produce",
  "salePrice": 2.99,
  "bundlePrice": null,
  "buyQuantity": null,
  "currency": "USD",
  "regularPrice": 4.49,
  "regularPriceReliable": true,
  "savings": { "amount": 1.5, "percent": 33, "isConditional": false },
  "onSale": true,
  "promotion": {
    "type": "sale",
    "condition": "Buy 2 or more",
    "conditionsText": "Buy 2 or more",
    "membershipRequired": false,
    "couponCode": null,
    "buyQuantity": null, "getQuantity": null, "minQuantity": null, "minSubtotal": null
  },
  "expiresAt": "2027-01-07T23:59:59Z",
  "imageUrl": "permission-safe URL or null",
  "productUrl": "allowed URL or null",
  "sizeQuantity": 16, "sizeUnit": "oz", "sizeReliable": true,
  "unitPrice": 0.1869, "unitPriceUnit": "oz",
  "observedAt": "ISO", "dataAsOf": "ISO", "sourceRetrievedAt": "ISO",
  "isDemo": false,
  "ranking": {
    "version": "v1", "score": 0.767, "relevance": 1.0,
    "retailerMatch": true, "categoryMatch": true, "interestMatch": true,
    "savings": 0.6681, "price": 0.0,
    "savingsAmount": 1.5, "savingsPercent": 33,
    "matchedInterests": ["Berries"], "savingsConditional": false
  },
  "comparison": null
}
```

Notes:

- Existing `DealCard` uses `id`, `name`, `brand`, `size`, `retailerId`, `retailerName`, `categoryId`, `categoryLabel`, `salePrice`, `regularPrice`, `regularPriceReliable`, `promotion`, `expiresAt`, `imageUrl`, `ranking`; this shape is compatible with provided labels. Backend `categoryId`/`retailerId` are canonical slugs; the frontend must update static option maps for icons/tones/filter keys (section 9).
- `salePrice` is the verified display effective price for one package or multi-buy per-item price (with condition visible). For multi-buy, `bundlePrice` and `buyQuantity` preserve the bundle. For non-numeric BOGO/coupon with no deterministic price, item is excluded in V1.
- `regularPrice` is null when missing/unreliable; `savings` is null in that case. `savings.isConditional` is true for member/coupon/multi-buy/BOGO/restricted offers. Never present conditional savings as universal verified savings.
- `promotion.condition` is the displayed short condition for existing `DealCard`; `conditionsText` is the full preserved wording. Structured fields remain available.
- `comparison` is nullable/optional metadata per section 5. Saved collection detail adds safe snapshot provenance fields (`sourceName`, `authorizationVersion`, `sourceArtifactId`, `sourcePageNumber`, `extractionCandidateId`, `attribution`, `disclaimer`, `sourceRetrievedAt`) where permitted.
- For saved snapshots, `id` is the snapshot item ID; listing/promotion/canonical IDs are traceability references and may become null if records are removed. Display values never change.

### 7.5 Save generated collection

`POST /api/deal-generation/requests/:requestId/collection`

Headers: JSON; optional `Idempotency-Key` (the request itself is unique per request). Body: `{ "name": "optional name up to 80 chars" }`.

- Owner only; request must be terminal `completed`/`partial` with at least one preview item.
- If already saved: `200` with existing summary (`idempotent: true`). If preview empty: `409 empty_collection`. If not terminal: `409 request_not_terminal`. If permission/snapshot rules block all items: `403 snapshot_not_allowed` (or save allowed subset with warning if some items remain).
- First save: `201` with summary (not full item list):
  ```json
  { "collection": { "id": "uuid", "name": "Mariano's & Garden Fresh · Jan 1, 2027",
      "savedAt": "ISO", "generatedAt": "ISO", "dataAsOf": "ISO|null",
      "itemCount": 5, "status": "ready|partial", "requestId": "uuid" } }
  ```
- Saving copies/sets the snapshot; it never fetches retailers or recalculates prices.

### 7.6 List and read saved collections

**`GET /api/collections`** — owner only; list saved collections, newest saved first:

```json
{ "collections": [ { "id": "uuid", "name": "...", "savedAt": "ISO", "generatedAt": "ISO",
  "dataAsOf": "ISO|null", "itemCount": 5, "status": "ready|partial",
  "warnings": [] } ], "count": 1 }
```

**`GET /api/collections/:collectionId`** — owner only; return full immutable snapshot:

```json
{ "collection": {
  "id": "uuid", "name": "...", "savedAt": "ISO", "generatedAt": "ISO",
  "status": "ready|partial", "dataAsOf": "ISO|null", "warnings": [],
  "preferences": { "selectedRetailers": [], "selectedCategories": [], "productInterests": [] },
  "items": [ /* same item shape plus snapshot provenance; items in saved rank order */ ]
} }
```

- Unknown or another user’s ID returns `404` (do not leak existence).
- Display fields are read from snapshot rows only; do not join live catalog values into display fields. Traceability IDs are optional and nullable.

### 7.7 Rename and delete saved collections

**`PATCH /api/collections/:collectionId`** body `{ "name": "New name" }` — owner only; normalize trim/whitespace, 1–80 chars. Updates `name` only; returns updated summary/detail. Any attempt to change prices/terms/items is rejected (`400 immutable_snapshot`).

**`DELETE /api/collections/:collectionId`** — owner only; deletes collection and snapshot items; returns `204` (idempotent for owner; unknown/foreign ID returns `404`). Does not delete the generation request or shared catalog.

### 7.8 HTTP status and error codes

| HTTP | Code examples | Meaning |
| --- | --- | --- |
| 400 | `invalid_body`, `invalid_preferences`, `invalid_name`, `immutable_snapshot` | Client input invalid; user can fix. |
| 401 | `unauthenticated` | Missing/expired session; sign in. |
| 403 | `snapshot_not_allowed`, `source_not_permitted` | Permission/policy blocks action. |
| 404 | `request_not_found`, `collection_not_found` | Unknown or not owned; do not leak. |
| 409 | `idempotency_conflict`, `request_not_terminal`, `empty_collection` | State conflict; no duplicate or fake collection. |
| 429 | `rate_limited` | User/IP rate limit; use `Retry-After`. |
| 500 | `internal_error` | Safe generic failure; log correlation ID server-side. |
| 503 | `catalog_busy`/`temporarily_unavailable` | Queue/DB/external outage; bounded retry guidance. |

---

---

## 8. Frontend integration requirements

No frontend files are modified in DC3.7. This section defines what the later frontend milestone must change to replace demo behavior.

### 8.1 Current module mapping

| Current frontend behavior | Replacement requirement |
| --- | --- |
| `DealsPage.jsx` calls `generateDealCollection()` with a `scenario` select (`normal`, `empty`, `failure`) and shows simulated `GENERATION_STEPS`. | Remove scenario control and simulated progress. Require server preferences/locations first, then call `POST /api/deal-generation/requests` with an idempotency key and no authoritative preference/location body. Poll `GET .../requests/:id`. Never synthesize empty/failure outcomes. |
| `dealGenerationService.js` filters `DEAL_FIXTURES` and waits with timers. | Replace with API client functions for create/status/result/save. Do not import `DEAL_FIXTURES` into the production generation path. Remove simulated delay/progress and `SIMULATED_FAILURE_CODE`. |
| `demoCollectionStore.js` stores latest result in `sessionStorage`. | Store only the active request ID in session state/sessionStorage if needed for reload resume. Load preview through owner-authenticated `GET .../result`. Do not treat browser storage as catalog truth. |
| `DealCollectionPage.jsx` reads `loadLatestDemoCollection()` and saves via `saveGeneratedCollection()`. | Read the current request result from the API (or navigate to the saved collection); save with `POST .../requests/:id/collection`; disable Save for empty results. Keep client-side filters/sorts over returned items, but use backend canonical fields and labels. |
| `savedCollectionsService.js` reads/writes `localStorage` for saved collections. | Replace with API-backed list/detail/rename/delete (`/api/collections`). Remove browser persistence for production saved collections. Do not silently merge old localStorage demo collections. |
| `SavedCollectionsPage.jsx`, `SavedCollectionDetailPage.jsx`, `useSavedCollections.js` read localStorage snapshots. | Fetch authenticated lists/details from API; handle 401/404/loading/errors; rename/delete through API; display saved date, data-as-of, partial warnings, original validity, and “saved snapshot” labels. |
| Demo notices, “Demo deal” badges, sample labels, demo-only footers. | Replace with live-state notices: source attribution, data-as-of/freshness, partial/unavailable warnings, conditions, and “saved snapshot” labels. When no source is permitted, show an honest unavailable/empty state, not fake demo offers. |
| `DealCard.jsx` already renders generic deal fields and conditions. | Keep compatible fields in API items. Ensure non-demo mode does not label demo; handle `regularPriceReliable=false/null`, conditional savings, bundle/multi-buy display, and optional lowest-verified-price badge. Do not invent a regular price or savings. |
| `fixtureDeals.js` is used only for local demo tests/previews. | Keep fixtures out of production generation; tests can use synthetic API fixtures or mocked responses. Do not ship demo fixtures as live offers. |
| `PreferencesPage.jsx` / `preferencesService.js` store preferences in localStorage with hard-coded frontend option IDs. | Use `GET/PUT /api/preferences` for authenticated server state and `/api/catalog/options` for supported retailers, canonical categories, and locations. Require one explicitly selected location per selected retailer. Add explicit browser-data import preview/confirm. Do not write authenticated preference changes to localStorage; keep legacy demo data separate. |
| `ranking.js` / `dealPricing.js` / `dealCollection.js` client helpers. | Backend returns authoritative rank/score/savings fields. Client filters/sorts/groups may use compatible helpers, but must not recalculate fake savings or override backend eligibility. `hasReliableRegularPrice` must still hide savings when `regularPriceReliable=false`. Use backend rank/order for relevance sort. |
| Authentication: Better Auth exists, but no generation API client. | Use same-origin `/api` calls with session cookies (`credentials: "include"`); handle 401 by sending the user to sign in. Never store credentials/tokens in localStorage or expose server secrets. |

### 8.2 Required generation UX behavior

1. **Review stage:** show server preferences and explicitly selected locations. If a selected retailer lacks a valid location, block generation and prompt for selection or retailer removal. Give a clear honest note that deals depend on currently available authorized sources. Remove the “prototype outcome” selector.
2. **Start:** one click sends the request; disable duplicate clicks and reuse the same idempotency key for network retries. Do not create a new request on browser retry of the same click.
3. **Progress:** show real request status and per-retailer outcomes from polling. Translate statuses to plain labels such as “Checking fresh deals”, “Collecting Garden Fresh”, “Ranking your deals”. Do not show fake percentages or timed steps. Progress percent may reflect completed retailer branches.
4. **Results:** navigate to collection view from the request result. Show item count, ranked deals, conditions, reliable savings only, validity, data-as-of, and partial/stale warnings. Existing filters/sorts can remain for the returned collection.
5. **Save:** call the save endpoint; after success show the saved collection link and update `savedCollectionId`. A repeat click returns the existing collection. Handle permission/empty/conflict errors.
6. **Retry:** a failed request can show “Try Again” which creates a **new** request with a new idempotency key. Polling network errors retry the same status read with backoff; they do not create another generation request.
7. **Reload:** if the page reloads during generation, restore the latest request ID from session state and resume polling/status retrieval. If the ID is missing or the user is signed out, return to the review/sign-in state.
8. **No data lies:** never show demo fixtures, fabricated prices, placeholder discounts, or simulated stale/empty/failure outcomes in production. An empty result is an honest result.

### 8.3 Retailer/category mapping requirements

- Backend sends stable canonical slugs and display names from DC3.8 D3. The ten existing frontend category IDs remain valid canonical categories; add `seasonal-holiday` when shown.
- V1 supported retailer slugs are `marianos`, `garden-fresh`, and `jewel-osco`; remove Walmart/Target selectable options (DC3.8 D1). Frontend reads options from `/api/catalog/options`.
- Browser legacy preferences use canonical category IDs for the ten existing categories. The explicit import path maps/validates all values and never silently drops Walmart/Target or unknown values.
- Missing/unknown visual metadata must fall back safely to name/label; it must not hide the deal or change identity.
- The existing saved filters (`retailerId`, `categoryId`, price, savings, sort, group) must be rechecked against canonical fields and labels. Do not treat a missing category as a selected category.

### 8.4 Legacy demo data

- Existing localStorage saved demo collections are not account data. They are not migrated, uploaded, converted, or merged into account collections (DC3.8 D4). Do not promise preservation.
- Keep them separate with a notice or let the user delete them until the owner decides the legacy UX. Never mix demo snapshots with server-backed saved collections.
- Browser preferences are handled separately by the explicit confirmed import path in DC3.8 D4; that import never includes demo saved collections.

---

## 9. Error and empty states

### 9.1 HTTP/API errors at the frontend

| Condition | API behavior | Required UI behavior |
| --- | --- | --- |
| Invalid/missing preferences | 400 `invalid_preferences` with field list | Keep user on review; explain which field (retailer/category/interest/location) needs fixing. Do not generate. |
| Not signed in/session expired | 401 `unauthenticated` | Show sign-in prompt; preserve draft preferences locally until sign-in if desired. |
| Rate limited | 429 with `Retry-After` | Disable double submissions; show wait guidance; do not create parallel requests. |
| Idempotency conflict | 409 `idempotency_conflict` | Treat as client bug/stale submission; do not silently create another request with same key. Prompt user to start a new generation. |
| Request not found/other user | 404 | Generic “not found or no longer available”; never reveal another user’s data. |
| Empty save | 409 `empty_collection` | Disable Save when items array is empty; if called, show “This collection has no deals to save.” |
| Save not terminal/permission blocked | 409/403 | Explain the request is still finishing or snapshot is not allowed; keep preview visible if permitted. |
| Temporary server/queue outage | 500/503 | Safe retry message; polling retries with backoff; no fake results. |

### 9.2 Request terminal and empty states

| Request state | `emptyReason` | UI message/action |
| --- | --- | --- |
| `completed` with items | null | Show results normally. |
| `completed` with zero items | `no_matching_deals` | Honest empty state: current deals exist for the selected retailers but none match the selected categories/interests now. Offer Edit Preferences / Generate Again. Do not say a retailer failed. |
| `partial` with items | null | Show usable results plus a warning banner naming unavailable/failed/stale retailers. Save allowed if at least one item and snapshot permission passes. |
| `partial` with zero items | `no_matching_deals` or `all_results_stale` | Show warnings and empty state; explain usable retailer had no matches and another branch was unavailable. No Save. |
| `failed`, no usable branches | `all_retailers_unavailable` / `all_results_stale` / `no_permission` / `no_active_location` | Show error/empty state with safe reason and retry/edit preferences. No fake demo results. |
| Branch `unavailable` reason `permission_required`/`no_source` | — | In warning, say that retailer is not currently available; do not mention legal details or promise a time. |
| Branch `stale_data` | — | Say current data could not be refreshed; no verified stale prices are shown; other retailers can still appear. |
| Collection timeout | — | Mark only affected branch failed/timeout; show partial results if any; allow retry. |
| All promotions expired | `no_matching_deals` or `all_results_stale` based on branch state | No expired deal shown; suggest Generate Again/preferences. |

### 9.3 Warning codes (proposed)

Use stable safe codes with user messages:

- `retailer_unavailable`, `permission_required`, `no_active_source`, `location_unavailable`, `location_requires_reselection`, `no_supported_location`, `collection_busy_other_location`
- `stale_data`, `collection_failed`, `collection_timeout`, `partial_collection`
- `no_matching_deals_for_retailer`
- `snapshot_partial` / `snapshot_items_redacted` when removal rules affect saved content.

Warnings never contain internal exception text, SQL, model prompts, secrets, or raw source content.

---

## 10. V1 boundaries

### 10.1 Included in V1 backend design

- Explicit user-initiated generation with authenticated request creation and idempotency.
- Server-side preferences and selected locations as the source of truth, with explicit confirmed browser-preference import (DC3.8 D4).
- Explicit one-location-per-retailer selection and validation (DC3.8 D2); no default fallback.
- Fresh shared catalog reuse and on-demand collection coordination through DC3.6 using one active retailer run (DC3.8 D5).
- Strict deal eligibility, reliable savings handling, conditional conditions, deterministic ranking.
- Basic confirmed-equivalent comparison metadata and lowest-verified-price flags for current eligible offers.
- Immutable generated/saved snapshot content, ownership, idempotent save, list/detail/rename/delete APIs.
- Complete/partial/failed/empty states and safe warnings.

### 10.2 Deferred (not in V1)

- Scheduled or recurring generation, automatic prewarming, cron jobs.
- Weekly/daily emails, push notifications, renewal reminders.
- Social sharing, public collections, collaborative collections.
- Advanced recommendation systems, machine-learning ranking, learned user embeddings, click/conversion tracking, collaborative filtering, personalized pricing predictions.
- V2 grocery list enhancements (estimated prices from catalog, list-level comparison, smart substitutions, auto-adding deals, sharing lists).
- V2 comparison enhancements (dedicated side-by-side comparison page, price-history charts, price-drop alerts, multi-store basket optimization, advanced unit/condition normalization beyond V1 rules).
- Multi-location selection per retailer, store switcher history, saved dietary/allergen profiles.
- User cancellation API unless later approved; legacy local demo data migration decisions.
- Additional retailers beyond approved source scope.

---

## 11. Test scenarios

No tests are implemented in DC3.7. These are required cases for later API/workflow tests. Use synthetic fixtures and local test doubles; no live retailer, model, or production database calls.

| Area | Required cases |
| --- | --- |
| Auth and ownership | Unauthenticated create/status/result/save/list/detail/rename/delete → 401. User A cannot read/save/rename/delete User B’s request or collection (404, no data leak). User ID in body is ignored/rejected. Session expiry handled. |
| Request creation | Valid server preferences create request/request-retailer rows in one transaction; client-supplied preference/location snapshot is ignored/rejected as authority; missing/extra/invalid retailer/category slugs reject; >24 interests/label >48 reject; no retailers/no categories → `preferences_required`; missing selected location → `location_required`; inactive/unsupported/unauthorized location → `location_unavailable`/`location_requires_reselection`; retailer with no supported location unavailable; idempotency key replay returns same request; same key different body → conflict; concurrent double-click creates one request. |
| Preference save and import | `PUT /api/preferences` and `POST /api/preferences/import` commit all retailers/categories/interests/locations together or roll back all changes; a missing, inactive, or unauthorized location for one retailer leaves every other existing preference row unchanged; a validation error after valid fields rolls back all writes; retry with the same key is idempotent; failed import leaves client browser data intact. |
| Freshness/reuse | Fresh branch → `using_fresh_catalog`, no run created; stale/missing branch → attach/create retailer run; concurrent requests attach to one active retailer run if location covered; two sources for one retailer are serialized and cannot run concurrently; queued run may add covered location under a row lock; concurrent queued-location addition and worker claim cannot interleave (worker sees the added location or the request sees `running`); running run lacking location returns `collection_busy_other_location`; no run for permission-blocked branch; stale/failed refresh returns `stale_data` and withholds old data as verified; expired promotion excluded even when source Fresh. |
| Retailer isolation | One branch permission blocked/timeout/collection failed; another succeeds → request `partial`, usable items present, warning only for failed branch. All branches fail → `failed`; no fake deals. One branch has zero matching deals while another has items → `completed`/`partial` correctly without unnecessary recollection. |
| Eligibility | Regular-price-only item excluded; expired/future/stale excluded; missing/unreliable regular eligible without savings; member-only preserved conditional; coupon code/condition preserved/not invented; BOGO with complete deterministic price eligible with condition, unclear BOGO excluded; multi-buy uses per-item effective price and preserves bundle; min quantity/limit not confused; store-only excluded at wrong location; unverified candidate/listing excluded; pending match eligible standalone but excluded from comparison; duplicate offers on one listing select deterministic primary offer. |
| Ranking | Exact worked examples A–E reproduce scores/ranks; relevance weight 0.60 greatest; interest match uses whole word/phrase and same category only; no interests yields equal base relevance; missing regular → savings 0/null display; conditional factor halves savings score; missing numeric price excluded; tie-break order deterministic; rounding to 4 decimals; ranking version present. |
| Comparisons | Confirmed same canonical + same reliable package → lowest verified price; different size + reliable unit basis → unit-price comparison; different size without unit basis → no comparison; unconfirmed/no-GTIN → no comparison; unreliable size/multipack/per-measure price → no comparison; member vs universal/coupon vs universal/condition mismatch → no direct lowest claim; tied lowest marks both; one comparable offer no lowest claim; expired/stale excluded; conditions preserved in comparison result. |
| Snapshots | Finalization creates one preview snapshot for items; repeated finalization does not duplicate; saved snapshot copies exact displayed prices/terms/conditions/validity/provenance/ranking/preferences; catalog price change/expiration/match correction does not alter snapshot; save idempotent; empty result cannot save; partial snapshot allowed with warnings and status partial; Save rechecks permission/removal; rename changes name only; delete owner-scoped; foreign ID 404. |
| API/frontend contract | Item fields support existing DealCard shape without demo flags; provided retailer/category labels display for unknown IDs; result endpoint 202 vs terminal; status progress/backoff/terminal; error envelope and safe messages; 400/401/403/404/409/429/5xx mapping; polling retry does not create duplicate request; reload with request ID resumes; legacy localStorage data not silently merged. |
| Security/cost | No secrets/raw payloads in responses/logs/snapshots; no live fixture fallback when no source permitted; no paid model fallback in generation; snapshot/export permission flags enforced; source revocation hides/removes under policy; rate limit active-request cap works. |
| Deferred features | Confirm V1 does not invoke scheduled generation, email, sharing, ML ranking, V2 list/comparison enhancements, or additional retailers. |

---

## 12. Open decisions and no-implementation statement

### 12.1 Open decisions

1. **Retailer scope (resolved in DC3.8 D1):** V1 supports Mariano's, Garden Fresh Market, and Jewel-Osco. Walmart/Target are out of scope; Sam's Club is excluded. Update `AGENTS.md`, seed, frontend options, and backend registry in implementation milestones before live contract tests. No source has permission.
2. **Category taxonomy (resolved in DC3.8 D3):** canonical slugs are the ten existing frontend IDs plus `seasonal-holiday`. Legacy database slugs map to canonical slugs; add household/personal/seasonal seed rows and map legacy aliases. Server owns the registry; reviewers version the catalog mapping table.
3. **Preference persistence and browser transition (resolved in DC3.8 D4):** server preferences and selected locations are authoritative. Browser preferences use an explicit confirmed, validated, atomic, idempotent import after sign-in/registration. Server wins when initialized. Demo saved collections stay separate and are not migrated.
4. **Location selection (resolved in DC3.8 D2):** users must explicitly select one active authorized location per selected retailer before saving preferences or generating. No default fallback. Missing/invalid location returns `location_required` or `location_unavailable` / `location_requires_reselection`; no request or run.
5. **Preview vs saved snapshot schema:** approve a nullable `saved_at`/state on `generated_collections` (recommended) or another way to distinguish preview snapshots from Saved Collections. Also decide dedicated `ranking`/`comparison` JSONB columns versus versioned storage inside `promotion_details`.
6. **Ranking weights and policy:** confirm 0.60/0.25/0.15, internal relevance 0.25/0.30/0.45, 50% savings-rate cap, 0.50 conditional factor, min-max price score, and missing-price exclusion. Validate with permitted real data later; current examples are synthetic. Decide whether relevance must be lexicographic first rather than weighted sum.
7. **Product-interest matching:** confirm whole-word/phrase matching against normalized title/brand, same-category constraint, and no synonyms in V1. Decide whether reviewed synonym/brand aliases are needed.
8. **Non-numeric BOGO/coupon offers:** confirm exclusion from V1 ranked cards when no deterministic numeric effective price exists, or design a separate conditional-offer card/section. Proposal: exclude from ranked numeric cards; preserve data in catalog.
9. **Primary offer selection:** confirm one primary offer per listing, universal preferred over member-only, conditional-factor handling, and whether secondary offers should be shown as badges/cards later.
10. **Stale fallback:** DC3.6 open decision remains. Confirm whether a stale-only branch is withheld (`unavailable`/`stale_data`, proposed) or shown with a stale label and no verified savings.
11. **Comparison condition rules:** confirm condition classes and that only same-class, materially compatible offers compare. Decide whether multi-buy vs multi-buy with different quantities may compare by per-item unit basis, and whether lowest-price flags are displayed in V1 cards or only stored in metadata.
12. **Snapshot save timing and empty results:** confirm snapshot is created at finalization and marked saved later; confirm completed-with-zero-deals returns empty result and cannot be saved; confirm partial requests with items can be saved with warnings.
13. **Legacy browser data:** decide whether old localStorage demo collections are deleted after notice, kept in a separate legacy view, or exported; never auto-merge into account collections.
14. **API operational choices:** finalize endpoint base path, same-origin auth/CSRF/CORS handling, per-user rate limits/active request cap, polling backoff/timeout, whether request history/list API is needed, and whether cancellation is deferred.
15. **Idempotency conflict behavior:** confirm same-key/different-body returns 409 (recommended) versus returning existing request; confirm whether server generates an idempotency key when the header is absent.
16. **Provenance exposure:** decide which traceability IDs and attribution fields are returned in saved collection responses versus kept internal; never expose raw evidence or secrets.

### 12.2 Approved requirements vs proposed rules

| Item | Status |
| --- | --- |
| Users initiate generation explicitly; no scheduled generation or demo data in production. | **Approved requirement** |
| Only currently-on-sale, accepted/verified promotions; expired/stale excluded; missing data stays missing; reliable savings required. | **Approved requirement** |
| Preserve membership/coupon/quantity/multi-buy conditions; one retailer failure does not block others. | **Approved requirement** |
| Reuse fresh shared catalog; refresh only when needed through DC3.6 on-demand collection. | **Approved requirement** |
| Relevance greatest ranking weight; no ML recommendations in V1. | **Approved requirement / baseline weights proposed** |
| Confirmed matches only for cross-retailer comparison; reliable unit info; no uncertain equivalence. | **Approved requirement** |
| Saved collections preserve displayed prices and promotion terms/provenance; ownership enforced. | **Approved requirement** |
| Exact API paths/JSON shapes, ranking sub-weights, conditional factor, primary-offer rule, empty/warning codes, preview/save schema field, poll cadence. | **Proposed rule** |
| Retailer/category reconciliation, preference/location persistence, and explicit location selection are resolved in DC3.8 D1–D4. Stale fallback, snapshot schema fields, and legacy demo-collection UX remain open owner decisions. | **Resolved / remaining open decisions** |

---

### 12.3 Files reviewed

- `AGENTS.md`
- `docs/architecture/dc3.1-data-collection-architecture.md` through `dc3.6-freshness-background-processing.md`
- `src/deals/dealGenerationService.js`, `dealPricing.js`, `ranking.js`, `dealCollection.js`, `dealFormatting.js`, `fixtureDeals.js`, `demoCollectionStore.js`
- `src/collections/collectionSnapshot.js`, `savedCollectionsService.js`, `useSavedCollections.js`
- `src/preferences/preferencesData.js`, `preferencesService.js`, `usePreferences.js`
- `src/components/DealsPage.jsx`, `DealCollectionPage.jsx`, `DealCard.jsx`, `SavedCollectionsPage.jsx`, `SavedCollectionDetailPage.jsx`, `DashboardPage.jsx`, `PreferencesPage.jsx`
- `src/App.jsx`, `src/auth/config.js`
- `src/db/schema/generation.js`, `collections.js`, `catalog.js`, `reference.js`, `users.js`, `index.js`, `src/db/seed.js`
- `drizzle/0003_collection_runs.sql`, `0005_deal_generation.sql`, `0007_hardening.sql`
- `package.json`

### 12.4 No implementation

No API route, Inngest function, frontend change, schema change, migration, dependency, deployment, commit, or push was made. No tests were run; this is a design-only deliverable. Changes remain uncommitted for owner review.

