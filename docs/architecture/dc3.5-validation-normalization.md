# DC3.5 — Validation, Normalization, and Product Matching

**Status:** Design proposal for owner review. No schema change, migration, validation code, matching code, application change, deployment, commit, or push was made.

**Date:** 2027-01-01

**Scope:** Deterministic processing that turns extracted candidates from DC3.4 into trusted retailer listings, price observations, and promotions for the shared catalog. It applies to current initial retailers: Mariano's, Garden Fresh Market, and Jewel-Osco. Sam's Club is excluded. Walmart and Target are out of scope. No source has permission.

**Labels:**

- **Approved requirement** — set by `AGENTS.md`, DC3.1–DC3.4, or explicit owner direction.
- **Proposed rule** — recommended deterministic rule for owner review.
- **Open decision** — needs owner approval or a later schema decision.

---

## 1. Basis and target data model

### 1.1 Inputs reviewed

- `AGENTS.md` — catalog distinctions, conservative matching, price history, snapshot rules, no fabricated prices/conditions.
- DC3.1 — extraction/validation boundary, AI cannot publish, current permission checks.
- DC3.2 — target tables: `extraction_candidates`, `retailer_listings`, `price_observations`, `promotions`, `product_match_candidates`, provenance fields.
- DC3.3 — source/authorization scope, history, takedown.
- DC3.4 — artifact/page processing, extraction attempts, candidate contract, vision boundary.
- Existing database schema in `src/db/schema/` and existing frontend pricing rules in `src/deals/dealPricing.js`.

### 1.2 Existing implemented schema vs DC3.2 target

The repository currently has the original 21-table foundation. DC3.2 adds proposed tables and columns that are **not implemented yet**: locations, source/authorization links, artifacts, pages, extraction attempts/candidates, `regular_price_observation_id`, `regular_price_reliable`, `confidence`, `uncertainty_notes`, and full provenance on prices, promotions, and snapshots.

This document designs the target behavior against the DC3.2 model. A later schema/migration milestone must implement the target columns before validation code can persist accepted data. No schema change is made here.

### 1.3 Core deterministic boundary

**Extraction proposes. Validation decides. Shared ingestion writes.**

- An adapter, parser, OCR, vision model, or manual reviewer produces candidate fields and evidence.
- A deterministic validator checks field rules, evidence, deal qualification, and matching.
- Only an `accepted` candidate may cause catalog writes.
- AI never publishes a listing, price, promotion, match, or savings claim.
- Human manual review may accept or reject an uncertain candidate, but it must use the same field rules, evidence, and provenance. It cannot invent missing facts.
- Every missing value stays null. Do not fill, guess, average, derive, or copy a value from another field unless there is a specific deterministic rule below.

---

## 2. Candidate lifecycle and validation pipeline

### 2.1 Validation states

| State | Meaning | May enter shared catalog? | May display to users? | Exit paths |
| --- | --- | --- | --- | --- |
| `pending` | Extracted candidate awaiting deterministic validation. | No | No | `accepted`, `unverified`, or `rejected`. |
| `accepted` | All hard rules pass and evidence is sufficient. | **Yes.** Only accepted candidates create listings, regular-price observations, promotions, or match candidates. | Only after **deal qualification** passes: currently valid/fresh, source permission allows display, and conditions make the display honest. Accepted but expired, future, stale, or permission-blocked data is not a current deal. | Historical accepted; later corrections are new runs/candidates, not silent edits. |
| `unverified` | Some required evidence or fact is missing, ambiguous, contradictory but not clearly false, or needs human review. | **No** catalog writes. | **No.** Never displayed as a verified offer, not even with a warning. | Manual review moves to `accepted` or `rejected`; a later re-extraction creates a new candidate. |
| `rejected` | A hard rule failed, a source is unauthorized, or data is clearly invalid/expired/contradictory. | No | No | Terminal for that candidate. Re-extraction creates a new attempt/candidate, never flips the old row silently. |

**Rule:** only `accepted` candidates can enter the shared catalog. `unverified` candidates are withheld. `pending` and `rejected` never appear in user APIs, deal rankings, comparisons, saved snapshots, or exports.

### 2.2 Lifecycle diagram

```mermaid
stateDiagram-v2
    [*] --> pending: extraction attempt stores candidate
    pending --> accepted: all hard rules pass + evidence complete
    pending --> unverified: missing/ambiguous/conflicting evidence or needs review
    pending --> rejected: hard rule or authorization failure

    unverified --> accepted: manual review + same rules pass
    unverified --> rejected: manual review rejects
    unverified --> unverified: insufficient evidence remains

    accepted --> [*]: stored with provenance; may become historical/expired
    rejected --> [*]
```

### 2.3 Deterministic validation order

The validator runs in fixed order. A failure at a hard gate stops the candidate; do not continue to later stages that could mask the cause.

1. **Permission and provenance gate.** Current source authorization covers this run/artifact/page/location/action; run is not cancelled; candidate key is valid; artifact/page/attempt/candidate links match the run, source, retailer, and location. A failed or mismatched gate means `rejected` or no catalog write. Missing provenance is a hard failure for catalog acceptance.
2. **Strict structure and type validation.** Candidate schema, required fields, allowed promotion types, lengths, numeric bounds, date patterns, evidence shape. Malformed structure is `rejected`.
3. **Source-specific / extraction-specific sanity.** Page/record reference exists; field evidence points to the same artifact/page/record; source item index is valid; no duplicate candidate for the same run/location/page item unless it is an explicit distinct offer.
4. **Field validation.** Apply section 3 rules to product identity, identifiers, prices, conditions, dates, and evidence. Missing optional facts stay null. Missing hard facts produce `unverified` (if potentially recoverable) or `rejected` (if clearly invalid).
5. **Normalization.** Create normalized comparison keys and canonical units/categories without overwriting display text or losing distinctions. Normalization is not permission to merge products.
6. **Deal qualification.** Apply section 4: currently-on-sale, valid dates/freshness, price separation, savings reliability, conditions preserved, unit-price reliability. A regular-price-only item is not a deal.
7. **Matching and dedupe.** Resolve the listing key; run conservative matching (section 6); create match candidates only when rules allow. Never confirm an uncertain match.
8. **Final state.** `accepted`, `unverified`, or `rejected`, with machine-readable `validation_errors` and no raw payload. Only accepted continues to catalog writes.

### 2.4 Manual review rules

- Manual review uses a controlled operator path, not a public endpoint or admin UI.
- Reviewer must open the original artifact/page or structured field evidence, compare the candidate, and record `reviewed_by`, `reviewed_at`, and short `review_notes`.
- Reviewer may correct only fields directly supported by the source evidence. If the source does not print a regular price, the reviewer cannot add one.
- Reviewer cannot override hard rules: authorization, provenance, expired dates, negative prices, unsupported units, invalid GTIN check digit, conflicting store-only restrictions, or missing evidence for a required field.
- Manual acceptance uses the same catalog write transaction and idempotency keys as automated acceptance.
- Manual match confirmation is a separate action recorded on `product_match_candidates` (section 6.6).

---

## 3. Field validation matrix

### 3.1 Identity fields

| Field | Required? | Validation rules | If missing / invalid |
| --- | --- | --- | --- |
| **Product name / title** | Hard required. | Cleaned display text after Unicode NFC, trim, and whitespace collapse. Non-blank. Max 240 characters. Reject control characters, HTML tags, and placeholder strings such as `N/A`, `unknown`, `product`. Do not strip brand, size, variant, or pack count from the stored display title. | Missing/blank/placeholder → `rejected` (`missing_title`, `invalid_title`). Ambiguous but readable title → `unverified` only if identity cannot be determined; do not invent a better title. |
| **Brand** | Optional, conditional for matching. | If present: non-blank after trim/whitespace collapse, max 120 characters, no HTML/control chars. Store as printed (minor whitespace/case cleanup only). Preserve normalized brand key separately. Do not infer brand from title unless the source explicitly labels a brand field; if inferred by a model without explicit evidence, treat as null. | Missing/blank → store `NULL`. Do not reject a valid deal only for missing brand, but it cannot auto-confirm a match. Contradictory brand vs evidence → `unverified`/`rejected` as applicable. |
| **Package size quantity** | Optional; required for unit price and automatic size-based matching. | Numeric > 0 and within numeric(10,3); at most 3 decimal places. Parse only from printed/source value. Simple package/weight/volume/count only. Do not round a value to fit. Do not flatten complex multipacks (see 3.2). | Missing or complex/ambiguous → `size_quantity = NULL`, `size_unit = NULL`, `size_reliable = false`. Candidate may still be accepted without unit price, but no size-based matching or comparison. |
| **Unit** | Paired with quantity. | Controlled vocabulary: `lb`, `oz`, `fl_oz`, `g`, `kg`, `ml`, `l`, `each`, `count`. Normalize spelling/plural aliases; keep `oz` (weight) and `fl_oz` (volume) distinct. Do not treat `each` and `count` as interchangeable. Unknown/ambiguous unit → null. | Missing/invalid → both size fields null, `size_reliable = false`; unit price and size match are blocked. |
| **Multipack / pack configuration** | Optional; required to compare multipacks. | Preserve printed pack expression in title/evidence (for example `2 x 12 oz`, `12-pack`). Do not silently flatten into a single unit for identity or matching. For V1, complex multipack has `size_quantity = NULL`, `size_unit = NULL`, `size_reliable = false` unless the source provides explicit separate pack count and total net content and a rule is approved. | Missing/unparsed → still a normal single listing whose title keeps the pack wording; `size_reliable = false`. Unit price blocked. Matching requires pack configuration equality or manual review. |
| **UPC / GTIN** | Optional; strong identity when valid. | Strip spaces and hyphens. Require digits only. Accept GTIN-8, GTIN-12 (UPC-A), GTIN-13, GTIN-14. Validate the GS1 check digit. Preserve leading zeros. Normalize by zero-padding only per GTIN rule after validation; never drop leading zeros. | Missing → `NULL`. Invalid length/check digit/non-digits → set `NULL` and add `invalid_gtin` error. If the identifier is the only identity and the title/size are ambiguous, mark `unverified`; do not use an invalid GTIN for matching. |
| **Retailer identifier / SKU** | Optional; required only if the source uses one as listing key. | Trim outer whitespace; preserve internal characters, case, leading zeros. Max 120 characters. Never use a retailer ID as a cross-retailer match key. If the same retailer+location+external ID maps to conflicting product identities/packs, do not merge silently; flag conflict. | Missing → use deterministic `source_key` fallback. Invalid/conflicting → `unverified` or separate listing pending review; never overwrite another listing. |
| **Category** | Optional. | Map retailer category text to the shared `categories` table with a reviewed deterministic mapping. Keep `retailer_category` text verbatim. Do not infer category from brand alone. Category is a navigation field, not proof of equivalence. | Unmapped → `category_id = NULL`, keep raw category text. Do not reject a valid deal only for an unmapped category. |

### 3.2 Package size and multipack rules

- Simple quantity: `12 oz`, `1 lb`, `6 ct` → parse number and canonical unit; `size_reliable = true` only when the printed value is unambiguous and the unit is recognized. Preserve the printed form in the title/evidence.
- Same-dimension conversions for comparison: `1 lb = 16 oz`; `1 kg = 1000 g`; `1 l = 1000 ml`; `dozen = 12 count`. Do not convert between count, weight, and volume; do not convert `fl_oz` to `oz`.
- Price-per-measure offers (`$1.99/lb`, `$0.99/oz`): with the current schema there is no explicit price-basis field. Do not treat a per-pound price as the price of an arbitrary package. V1 conservative rule: keep the printed expression in title/evidence, set package size/reliability only if the source explicitly sells a fixed package with that weight, and otherwise mark the candidate `unverified` with `price_basis_unsupported` until a schema decision adds a price-basis field. This is an open decision in section 10.
- Complex multipack (`2 x 12 oz`, `12-pack of 12 fl oz`) → preserve pack wording; do not compute unit price or automatic equivalence from a flattened total. If a source explicitly supplies total net content and pack count as separate fields, keep both in evidence/title; V1 still requires identical pack configuration for matching and blocks unit price unless a pack-aware rule is approved.
- `each` means sold per item; `count` means a count inside a package. Never infer weight from a count.
- If a size is present but unreliable (for example "family size" without a weight/count), store it as null/unreliable, not as a guessed quantity. Unit price is null.

### 3.3 Pricing fields

| Field | Required? | Validation rules | If missing / invalid |
| --- | --- | --- | --- |
| **Currency** | Hard required for any price. | Uppercase ISO 4217; V1 only `USD` for the three Illinois candidates. No FX conversion. | Missing → `USD` only if source contract states USD; otherwise currency unknown and price fields cannot be accepted → `unverified`. Non-USD → `rejected` (`unsupported_currency`). |
| **Sale / promo price** | Conditional: required for a price-based promotion; not always required for BOGO/coupon/member. | Parse numeric >= 0 from printed/source value. Store exact cents; reject values with more than 2 decimal places unless the source value is a unit rate (which is outside simple package pricing). $0 is allowed only with explicit free wording/evidence. Must be <= reasonable max (numeric(12,2) bound). Keep sale and regular separate. For multi-buy, see 4.2: `promo_price` is the total bundle price and `buy_quantity` is the item count; preserve condition text. For price-per-measure offers, apply 3.2. | Missing sale price with no other sale benefit → not a deal (`rejected`/`not_on_sale`). Unparseable/ambiguous price text → `unverified` (`ambiguous_price`); never guess or average. Negative or over-bound → `rejected`. Price per measure unmapped → `unverified`. |
| **Regular price** | Optional; required only to show savings or compare regular price. | Use only when the source explicitly prints or returns a regular/original/was price for the same item, same unit/price basis, and same conditions. Reject MSRP, manufacturer list price, 90-day median, sale price copied as regular, or an inferred regular price. Must be numeric > 0 and <= bound. `regular_price_reliable = true` only when explicit, comparable, and greater than the sale price for a simple price comparison. If regular price is explicit but comparability is uncertain, do not create a catalog observation; keep it on the candidate with `regular_price_reliable = false`; never show savings. | Missing regular price → `NULL`; no price observation; no savings amount/percent. Regular price equal to or lower than sale price → do not create a reliable savings link; if both are explicitly printed for the same item, mark `rejected` (`regular_not_greater_than_sale`) for review. Ambiguous "was" value → unreliable, no observation/savings. |
| **Discount amount** | Optional. | numeric >= 0, <= bound; must be consistent with explicit source wording; do not derive from regular price unless a deterministic rule is approved for display only. | Missing → `NULL`; do not calculate a fake discount for storage. Contradicts prices/conditions → `unverified` or `rejected`. |
| **Discount percent** | Optional. | numeric > 0 and <= 100 with at most 2 decimal places. Must match explicit source wording or deterministic derived display rule when regular price is reliable. Do not store a percent derived from an unreliable regular price. | Missing → `NULL`. Out of range or contradicted by evidence → `unverified`/`rejected`. |
| **Unit price (derived display value)** | Optional; never invented from unreliable size. | Compute only when a listing has reliable package size/unit and comparable price basis, and only for display/snapshot. The stored catalog promotion does not need to store a derived unit price; generation snapshots may compute it only under the existing `unitPrice`/`sizeReliable` rules. | No reliable size/unit, multipack ambiguity, or per-measure basis unsupported → `unitPrice = NULL`; never show a unit price. |

### 3.4 Promotion and condition fields

| Field | Required? | Validation rules | If missing / invalid |
| --- | --- | --- | --- |
| **Promotion type** | Hard required for a deal. | Must be one of `sale`, `bogo`, `multi_buy`, `percent_off`, `amount_off`, `member`, `coupon`. Map extraction values: `membership` → `member`; `percent_off`/`amount_off` only when the source explicitly gives that benefit; `other`/`unknown` → `unverified` unless deterministic evidence maps to an allowed type. Must agree with prices and conditions. | Missing/unknown → `unverified` (or `rejected` if clearly not a promotion). For example, `bogo` with no quantity/condition evidence → `unverified`. |
| **Buy quantity / get quantity** | Conditional for `multi_buy`/`bogo`. | Positive integers, bounded (for example ≤ 1000). `multi_buy`: `buy_quantity` equals the number required for the bundle price (for example `4 for $5` → 4), `min_quantity = buy_quantity`; `get_quantity = NULL` unless an explicit buy-X-get-Y offer. `bogo`: set buy/get quantities from printed wording; do not assume 1+1 if wording is unclear. For an ordinary sale, leave these null/1 per convention; do not invent quantity limits. | Missing quantities for multi-buy/BOGO → `unverified`. Negative/non-integer → `rejected`. Conflicting printed quantities → `unverified`. |
| **Minimum quantity** | Optional. | Positive integer, bounded. Must be supported by printed/source condition. For multi-buy, equals the bundle quantity when required. Do not confuse "limit 2 per customer" with minimum purchase; put purchase limits in `conditions_text` (or a future structured limit field). | Missing → `NULL`. If printed limit is only a limit, do not store it as minimum. |
| **Minimum subtotal** | Optional. | numeric >= 0, <= bound, supported by source wording. | Missing → `NULL`. |
| **Membership required** | Conditional boolean. | `true` only when printed/source explicitly requires loyalty/membership/club/account; `false` only when the source is explicit or the condition list is complete and empty. Preserve the membership condition text. Never show a member-only price as a universal price. | Missing/ambiguous in a context where a member price may apply → `unverified` if it changes the price; otherwise `false` with no invented condition. Contradiction with evidence → `unverified`/`rejected`. |
| **Coupon code / coupon requirement** | Conditional for `coupon` or coupon-conditioned price. | Preserve source code exactly, bounded length; do not invent codes or convert a clipped offer/account offer into a universal code. If coupon wording exists but no code is printed, `coupon_code = NULL` and keep condition text; if a code is required to obtain the price and missing, `unverified` unless condition says "no code needed". | Missing code with coupon-required price → `unverified`; no fabricated code. |
| **Conditions text / validity wording** | Required when any condition applies; otherwise optional/null. | Store printed/source wording verbatim after whitespace cleanup, bounded length. Keep store-only, purchase limits, "while supplies last", membership, coupon, minimum purchase, flavor/variety restrictions, and unit qualifiers. Do not replace conditions with a summary that loses meaning. | Missing conditions for a conditional price → `unverified` if price depends on them; no conditional price may become universal. |
| **Validity start / end** | Conditional; required for document flyers; optional for live current API/feed when contract defines current offers. | Parse only explicit printed/source dates. Use retailer timezone. Valid from <= valid to. End date is inclusive through the end of that local day unless the source states a specific time. Reject placeholder dates such as `9999-12-31`. Do not infer an end date from the cycle, current date, or extraction time. Flyer-wide dates may be applied to items only when the flyer clearly states a flyer-wide range and the item has no override; record flyer-level evidence and note inheritance. | Missing/unreadable date for a document flyer → `unverified` (`validity_ambiguous`). Explicit expired date at validation → not a current deal: `rejected` (`expired_offer`) or retained as historical only if an approved historical workflow exists; default reject for collection. Future `valid_from` → accepted/non-expired but not displayed as current until it starts; no current-deal qualification yet. For current API/feed, null dates allowed only when adapter capability/contract states the response is current and freshness is checked; otherwise `unverified`. |
| **Source evidence and page reference** | Hard required for accepted. | Every non-null critical value must have evidence: short quote/field path tied to the same artifact, page/record, attempt, and candidate. For document sources, page ID/number must exist and belong to the artifact/run; structured feed evidence must be a real field path/value. Title, sale/promotion, validity basis, regular price (when relied on), conditions/membership/coupon, size (when relied on), and identifiers (when used for matching) need evidence. No evidence for optional brand/size → they stay null/unverified as applicable, not invented. | Missing/mismatched evidence → `unverified` or `rejected` (provenance mismatch is rejected; missing optional evidence nulls the optional field or withholds if required). Evidence quoting a different page/artifact/location → `rejected`. |
| **Confidence / uncertainty** | Optional metadata. | `confidence` 0–1 if present; `uncertainty_notes`/`validation_errors` short codes, no raw payload. Confidence is never a substitute for field rules and never grants acceptance. | Missing confidence allowed; low confidence can push to `unverified` but high confidence cannot override a failure. |

### 3.5 Candidate-level checks

- **Duplicate candidate:** same `(collection_run_id, location_id, candidate_key)` conflicts are reloaded, not accepted twice.
- **Conflicting same-source item:** two candidates for the same page/record/location with different values do not both become current offers; mark conflict `unverified` unless they are explicitly distinct offers (for example two different products or a separate store-only variant).
- **Location:** candidate location must be in the run and authorization scope; store-only condition must match the location; missing/wrong location → `rejected`.
- **Category mismatch:** category does not affect price validity; keep mapping separate.
- **Non-food/restricted items:** if source permission excludes alcohol/tobacco/prescription/age-restricted goods, those candidates are rejected before publication (`prohibited_item`). This is a scope decision in section 10.

---

---

## 4. Deal qualification and price rules

### 4.1 What counts as a currently-on-sale deal

A candidate is a **current deal** only when all of these are true:

1. Validation state is `accepted` and catalog write succeeded.
2. The promotion has at least one real sale benefit: a sale/promo price below a reliable regular price, a multi-buy bundle price, a BOGO/free-item benefit, a percent/amount discount, a member price, or a coupon price. A listing with only a regular price is not a deal.
3. The offer is **current** at display/read time: `valid_from <= now` when a start is known, and `valid_until > now` when an end is known. Expired offers are excluded from current deals and current comparisons.
4. Freshness passes: the source run is recent enough for that source class (live API/feed freshness TTL, or a flyer whose dates are current). Stale data is not shown as a current deal.
5. The source authorization is still active and allows display for that action; no current suspension, revocation, or removal profile blocks it.
6. Conditions are preserved. A member-only, coupon-only, quantity-required, multi-buy, store-only, or limit-conditioned price is never shown as a universal price.

**Future offers:** an accepted promotion whose `valid_from` is in the future is stored with history but is not a current deal until the start time. **Expired offers:** validation rejects a candidate that is already expired at validation time (`expired_offer`). Promotions that expire after being stored remain in history but are excluded from current deals, current savings, and current comparisons.

**No-date API/feed offers:** allowed only when the adapter/source contract states the response is the current offer and freshness is verified. Do not invent dates. If a source can return stale or historical offers without dates, dates are required or the candidate is `unverified`.

### 4.2 Promotion types, price storage, and conditions

`promotions.promo_price` is a single numeric field. Use these deterministic conventions to avoid treating a bundle price as a package price:

| Promotion type | `promo_price` meaning | Quantity fields | Other fields / conditions | Effective display price and savings |
| --- | --- | --- | --- | --- |
| `sale` | Price for one listing package (simple package price). | `buy_quantity` null or 1; `min_quantity` null/1; `get_quantity` null. | Conditions text if any; membership/coupon flags false unless conditioned. | Effective price = promo price. Savings only with reliable regular price for same package/unit/basis. |
| `multi_buy` | **Total price for the bundle** (for example `4 for $5` → `promo_price = 5.00`, `buy_quantity = 4`). | `buy_quantity = N`; `min_quantity = N` when N items are required; `get_quantity = NULL` unless explicit buy-X-get-Y. | Conditions text must keep the bundle wording. | Show the bundle condition. Effective per-item price = `promo_price / buy_quantity` only as a display derivation when the condition is shown. Do not store it as a single-package sale price. Savings compare the bundle total with reliable regular price × quantity; if regular is missing/unreliable, no savings. |
| `bogo` | Null unless the source prints a specific total/price. | Buy/get quantities from printed wording; do not assume 1+1 when unclear. | Conditions text must preserve the BOGO terms (equal/lower value, same item, limits). | Effective price requires explicit deterministic terms and reliable regular price. If terms are unclear, `unverified`; do not invent 50% savings. |
| `percent_off` | Null unless source gives a resulting price. | Quantity fields only if required. | Store explicit `discount_percent`; preserve conditions. | A display effective price may be derived from a reliable regular price and explicit percent only with the condition shown. No regular price → no savings. |
| `amount_off` | Null unless source gives a resulting price. | Quantity fields only if required. | Store explicit `discount_amount`; preserve conditions. | Same rule as `percent_off`; never apply an amount-off to a different size/bundle than stated. |
| `member` | Member price if explicitly printed/returned. | Quantity fields only if required. | `membership_required = true`; conditions text describes loyalty/member requirement. | Never a universal price or universal savings. Label as member price. Compare with other member offers only when conditions are comparable and preserved. |
| `coupon` | Coupon price if explicitly printed/returned. | Quantity fields only if required. | `coupon_code` if printed; coupon condition text required. | Never universal if a coupon is required. Keep coupon condition visible. No code → null code, not a guessed code. |

**Rule:** if the same sale benefit could be represented by two types, choose the most specific supported type with evidence (for example `4 for $5` → `multi_buy`, not `sale`). If type and fields conflict, mark `unverified` rather than picking one.

### 4.3 Regular price reliability and verified savings

Use the existing Grocery Bunny price rule from `src/deals/dealPricing.js` as the baseline:

- A regular price is reliable only when `regularPriceReliable !== false`, regular price is a finite number > 0, sale price is a finite number > 0, and regular price is strictly greater than sale price.
- Savings amount = round to cents `(regularPrice - salePrice)`, with standard two-decimal rounding.
- Savings rate = `amount / regularPrice`; percent = rounded integer percent.
- If the regular price is missing, unreliable, non-positive, or not greater than the sale price, savings amount and percent are null. Do not show $0 savings as a verified discount.

**Catalog qualification adds:**

- The regular price must be for the same item, same package/unit or explicit price basis, same conditions, and same location as the sale. A regular price for a different size, a different store, a membership-only price, or an MSRP is not comparable.
- `price_observations.regular_price_reliable` is true only under these rules. A promotion may link `regular_price_observation_id` only when that observation is reliable and from the same listing/location and comparable basis.
- If the source gives an explicit regular price but comparability is uncertain, do not create a `price_observations` row. Keep the candidate's regular price with `regular_price_reliable = false` for audit; never use it for savings, filters, rankings, or comparison. If the source gives no regular price at all, do not create a regular-price observation.
- **Verified savings** means the savings figure is computed from a reliable regular price and a numeric effective sale price for the same package/basis. Member/coupon/multi-buy conditions must remain visible; a conditional saving is not a universal saving.
- Unreliable regular prices must never be represented as verified savings. If only a sale price exists, the deal can still be accepted with no savings claim; the UI must not label it a verified discount.
- Sale price and regular price stay separate fields and separate catalog records. Never overwrite the regular price with the sale price, or use the sale price as the next regular price.

### 4.4 Unit-price qualification

- Unit price is optional and is a derived display/snapshot value, not a substitute for package price.
- It requires a reliable simple package size and unit (section 3.2), a numeric price with the same basis, and a supported conversion for display (for example price per oz or per lb from an ounce/pound package).
- Do not compute unit price when size is missing/unreliable, the unit is ambiguous, the item is a complex multipack without pack-aware rules, the price is per measure with an unsupported basis, or the offer is a multi-buy/BOGO whose price applies to a bundle rather than one package.
- Do not compare a per-count unit price with a per-weight unit price as if they were the same measure.
- Unit-price rounding/display convention is an open decision (section 10); until approved, unit price must not create a ranking/savings claim.

### 4.5 Qualification outcomes

| Situation | Candidate state | Catalog/display result |
| --- | --- | --- |
| Accepted sale with reliable regular price, valid dates, evidence, conditions preserved. | `accepted` | Listing + reliable regular observation + promotion; eligible for current deal if date/freshness/permission pass. Verified savings available. |
| Accepted sale with no regular price. | `accepted` | Listing + promotion; regular observation absent; savings null. Eligible as a current sale only without a verified-savings claim. |
| Regular price explicit but not comparable/reliable. | `accepted` only if sale itself is valid; otherwise `unverified`. | No regular observation/link; promotion has `regular_price_reliable = false`; savings null; no verified savings. |
| Regular price <= sale price for the same item. | `rejected` (contradictory prices) unless regular is discarded as unrelated; default reject for review. | No catalog write. |
| Regular-price-only listing, no sale benefit. | `rejected` (`not_on_sale`) | Not a deal; do not create a promotion. A regular observation alone may be stored only by a separate non-deal path if approved; V1 collection does not publish it as a deal. |
| Sale price only, explicit sale type, no regular, valid evidence/dates. | `accepted` | Sale listing/promotion with null regular/savings. |
| Member/coupon/multi-buy with preserved conditions. | `accepted` if all fields/evidence pass. | Catalog row carries condition; display must show condition; not universal price/savings. |
| No deterministic numeric price (for example unclear BOGO). | `unverified` unless the source states an exact non-price benefit with complete conditions and a policy exists. | No catalog write in V1; manual review may resolve. |
| Expired at validation or dates unreadable for a document flyer. | Expired → `rejected`; unreadable → `unverified`. | No current deal. |
| Unsupported per-measure price basis or multipack unit price. | `unverified` (price basis) or accepted without unit price (complex multipack, if package price itself is clear). | No misleading price/unit claim. |

---

## 5. Product normalization

### 5.1 Principles

1. **Preserve display meaning; derive keys separately.** Keep the cleaned display title, brand text, raw category, and evidence. Build comparison keys only for matching/search. Never replace a display title with a lossy matching key.
2. **Do not delete meaningful distinctions.** Keep organic, flavor, variety, fat content, sodium/sugar claims, scent, size, count, pack configuration, and preparation form.
3. **No guessing.** Unknown brand, variant, size, or unit stays null/unknown. Unknown does not equal "same as the other product".
4. **Deterministic and reviewable.** Normalization uses versioned rules/alias tables. No model output can directly confirm a canonical match or rewrite identity.
5. **Version the normalizer.** Store/record `normalization_version` with validation or match reasons so a later rule change can be audited and re-run.

### 5.2 Brand names

| Step | Rule |
| --- | --- |
| Display brand | Unicode NFC, trim, collapse internal whitespace, remove control chars. Preserve spelling and punctuation as printed. |
| Match key | Lowercase; normalize punctuation/apostrophes/hyphens to spaces; collapse spaces; remove trademark symbols (`™`, `®`) and generic corporate punctuation only. |
| Aliases | Use a small reviewed alias table only for proven equivalents (for example punctuation/spacing variants). Do not assume two similar brands are the same. `Kraft` and `Kraft Heinz` are not automatically equal; `Coca-Cola` and `Coca Cola` can alias. |
| Missing brand | `NULL`; never extract a guessed brand from title for automatic confirmation. |
| Do not | Strip meaningful brand words, merge parent/subbrand without review, or use a brand alone as product equivalence. |

### 5.3 Product titles

| Step | Rule |
| --- | --- |
| Display title | Unicode NFC, trim, collapse whitespace, normalize obvious dash/quote characters for readability only. Keep brand/size/variant/pack wording and product noun. No HTML/control chars. |
| Match tokens | Lowercase; normalize punctuation to spaces; remove only non-semantic noise tokens (`the`, `and`, `with`, generic `new`, `sale`, price strings, store name) after preserving the original display. Do not remove descriptors such as `organic`, `unsweetened`, `whole`, `skim`, `gluten free`, `diet`, `decaf`, `boneless`, `skinless`, `family size`, percentages, or flavors. |
| Order | Token-set comparison can help score candidates, but token overlap alone is not confirmation. Core product noun, brand, variant, size/pack must be compatible. |
| Do not | Do not strip the brand from the display title just because a brand field exists; do not remove pack count/size; do not remove words that distinguish variants; do not translate synonyms automatically without a reviewed table. |

### 5.4 Package sizes and units

| Input example | Canonical storage | Reliability / matching use |
| --- | --- | --- |
| `16 oz`, `16 ounce`, `16 ounces` | `quantity = 16`, `unit = oz` | Reliable for unit price/size match if printed clearly. |
| `1 lb`, `1 pound` | `quantity = 1`, `unit = lb` | Reliable; compare with `16 oz` by exact `1 lb = 16 oz`. |
| `500 g`, `0.5 kg` | canonical g/kg as printed; compare by exact conversion | Reliable; keep display as printed in title/evidence. |
| `12 fl oz` | `unit = fl_oz` | Volume; never convert to weight `oz`. |
| `1 l`, `1000 ml` | canonical ml/l; exact conversion for compare | Reliable. |
| `6 ct`, `half dozen` | count 6 | Reliable only when count wording is explicit. `dozen` = 12 count. |
| `2 x 12 oz`, `12-pack` | Complex multipack: keep printed expression; size fields null/unreliable in V1 unless approved pack-aware rules | No unit price; matching requires identical pack configuration or manual review. |
| `family size`, `large` | No quantity/unit | Size unreliable/null; no unit price; no automatic size match. |
| `$1.99/lb` offer | Price basis unsupported in current schema | Candidate `unverified` unless fixed-package exception applies; never treat as arbitrary package price. |

- Normalize unit aliases with a controlled table; reject unknown units. Preserve decimal precision; do not round `1.5 lb` to `2 lb`.
- Conversions are for comparison/display only. Do not convert `count` ↔ weight/volume or `fl_oz` ↔ `oz`.
- Unit price uses a chosen display base (for example per oz for weight/volume, per count for count) only after the base/rounding decision is approved. Keep both package price and unit price separately labeled.

### 5.5 Variants

- Extract variant attributes only from explicit title/structured fields/evidence: flavor, variety, scent, color, formula, fat/sugar/sodium level, organic, diet, caffeine, preparation (`sliced`, `shredded`, `ground`), size/pack.
- Store a normalized variant key/token set for matching; preserve display wording.
- **Conflict rule:** if two products have explicit conflicting variants, they are not equivalent, even if the GTIN matches (a GTIN/variant conflict needs manual review).
- **Unknown rule:** if one product lacks a meaningful variant and the other has one, do not auto-confirm; create a match candidate for review if the rest is compatible. Missing variant never means "same".
- Do not treat flavor/variety words as noise; `original` vs `unsweetened` vs `honey` are different variants.

### 5.6 Multipacks

- Preserve `N x Q U`, `N-pack`, and similar wording in the title/evidence.
- Do not flatten a multipack to `N*Q` for identity or automatic matching unless a pack-aware schema/rule is approved. A `2 x 12 oz` pack and a single `24 oz` container can have different unit economics and are not automatically interchangeable.
- V1: complex multipacks have `size_reliable = false`; no unit price; matching needs identical pack configuration plus brand/variant/size compatibility or manual review.
- A simple `6 ct` package of one product is not the same as a `6-pack` of a different container unless the title/pack evidence confirms the same configuration.

### 5.7 UPC/GTIN and retailer identifiers

- GTIN normalization: remove separators, verify digits and GS1 check digit, preserve leading zeros, normalize to the valid GTIN length (GTIN-8/12/13/14). Store canonical digits and keep the source form in evidence.
- A GTIN is a strong exact identifier. An invalid GTIN is null and never used for matching; record `invalid_gtin`.
- Retailer IDs/SKUs: trim outer spaces only; preserve case, leading zeros, and internal punctuation. Scope by retailer (and location where applicable). Never cross-match a retailer ID between retailers.
- If one GTIN has conflicting titles/sizes/variants across listings, do not merge automatically. Create a match conflict for manual review and keep listings separate until resolved.

### 5.8 Categories

- Keep `retailer_category` raw. Map to Grocery Bunny category IDs with a reviewed deterministic table (synonyms, singular/plural, department/subcategory mapping).
- Unmapped category → `category_id = NULL`; keep raw text. Do not force a wrong category to make filters work.
- Category is a browse/filter attribute, never proof of product equivalence. A category mismatch is a review signal, not by itself a price rejection.
- Canonical V1 category vocabulary and the legacy frontend/database mapping are fixed in DC3.8 D3. Canonical slugs are the ten existing frontend IDs plus `seasonal-holiday`. Legacy database slugs map as follows: `meat` and `seafood` → `meat-seafood`; `dairy` → `dairy-eggs`; `frozen` → `frozen-foods`; `holiday` → `seasonal-holiday`; add `household-essentials`, `personal-care`, and `seasonal-holiday` to the DB seed. Validation uses one server canonical registry. Preference writes/import and generation validation use canonical slugs; catalog mapping uses a reviewed, versioned rule table. Unmapped raw retailer categories stay `NULL` with raw text.

---

## 6. Product matching and duplicate detection

### 6.1 Principles

- **Confirmed equivalents only** may participate in cross-retailer price comparison. A match candidate is not a confirmation.
- Conservative default: when evidence is missing, conflicting, or ambiguous, do not confirm. Keep the listing unmatched or create a candidate for manual review.
- Matching is deterministic and versioned. AI may later suggest candidates, but it cannot confirm a match or publish a comparison.
- Same product at two stores is still two retailer listings (location-specific). A shared canonical product groups equivalents; it does not merge listings or prices.
- GTIN is the only automatic cross-retailer identifier. Title/brand/size similarity alone never auto-confirms in V1.

### 6.2 Matching methods and confirmation levels

| Method | When used | Result | Cross-retailer comparison? |
| --- | --- | --- | --- |
| Exact GTIN auto-match | Both listings have the same valid GTIN; brand/variant/size/pack are compatible and not conflicting. | `confirmed`, method `exact_gtin`. | **Yes**, when both listings are accepted and current. |
| Same retailer external ID | Same retailer + same location + same external ID and compatible identity. | Same listing (dedupe), not a cross-retailer match. | Not applicable. |
| Deterministic title/brand/size candidate | No shared valid GTIN (or one side missing), brand and size/variant/pack checks pass. | `candidate` only; never auto-confirmed. | No until manual confirmation. |
| Manual review confirmation | Reviewer verifies evidence/GTIN/size/variant/pack and confirms. | `confirmed`, method `manual_review`, reviewer recorded. | Yes after confirmation. |
| Rejected candidate | A hard conflict exists (brand/variant/size/pack/GTIN mismatch). | `rejected`. | No. |

### 6.3 Exact identifier and compatibility checks

**GTIN check:**

- Both sides have valid GTINs. If different → not equivalent; create no confirmed match (and no candidate if both valid and clearly different products, unless one is suspected data error; flag review).
- Same GTIN → continue compatibility checks. If both sides have explicit conflicting size, variant, or brand, do not confirm; record a conflict for manual review. A GTIN alone is not allowed to override contradictory printed facts.
- One side missing GTIN → cannot auto-confirm. Deterministic candidate rules may apply.

**Size compatibility:**

- Both sides have reliable sizes; convert within the same dimension (`lb`/`oz`, `kg`/`g`, `l`/`ml`, count) and compare exact converted amounts. Do not allow an arbitrary tolerance; use exact decimal arithmetic or a tiny floating-point epsilon only for conversion representation.
- Different dimensions (count vs weight vs volume), unreliable/missing size on either side, or complex multipack without matching pack configuration → not confirmed. A candidate may be created only if all other checks pass and the reviewer is asked to resolve size/pack.
- A size mismatch is a hard incompatibility for confirmation.

**Brand and variant compatibility:**

- If both brands are known, normalized brand keys must match (including approved aliases). If they conflict → not equivalent.
- If either brand is missing/unknown, no automatic confirmation; candidate for review only if other signals are strong.
- Extract variant tokens on both sides. Explicit conflicting variants → not equivalent. Unknown/missing meaningful variant on either side → no automatic confirmation; candidate for review.
- Category is a review hint only; never confirms or rejects equivalence by itself.

**Pack compatibility:**

- Simple packages compare by canonical size. Multipacks require the same pack configuration (count × per-item size) and are not auto-confirmed in V1 unless pack-aware structured data is approved. Missing pack info on one side blocks automatic confirmation.

### 6.4 Matching decision tree

```text
START: accepted listing L at retailer/location, candidate fields validated
|
|-- Step 1: Resolve listing identity
|   |-- Same retailer+location+external_id or source_key exists?
|   |     YES -> reuse listing; verify identity fields compatible
|   |            |-- conflict (size/GTIN/title variant) -> separate listing + conflict review
|   |            `-- compatible -> continue to matching for this listing
|   `-- NO -> create new listing with deterministic source_key
|
|-- Step 2: Duplicate canonical check
|   |-- Is there already a confirmed canonical product for this listing?
|   |     YES -> keep link; re-check conflicts; no new canonical
|   |     NO  -> continue
|
|-- Step 3: Valid GTIN present on L?
|   |-- NO -> go to Step 6 (no-GTIN candidate path)
|   `-- YES -> find canonical products/listings with same valid GTIN
|         |-- none -> create canonical product (seed) with GTIN-backed identity;
|         |           confirm only as its own product (no cross-retailer comparison yet)
|         `-- found -> check every existing GTIN-linked listing/product:
|               |-- brand known both sides and conflicts -> conflict/manual, no confirm
|               |-- variant known both sides and conflicts -> conflict/manual, no confirm
|               |-- both sizes reliable and differ after conversion -> conflict/manual, no confirm
|               |-- both sizes reliable and equal, variants compatible, brands compatible:
|               |     -> CONFIRM exact_gtin
|               |-- size/variant/brand missing on one side (not conflicting):
|               |     -> create candidate for manual review; not confirmed
|               `-- existing canonical has conflicting GTIN data -> conflict/manual
|
|-- Step 6: No shared valid GTIN
|   |-- Build normalized features: brand_key, title tokens, variant tokens,
|   |   size in canonical base, pack config, category
|   |-- Hard conflict (known brands differ, known variants differ,
|   |   reliable sizes differ, pack config differs)?
|   |     YES -> do not match; optionally record rejected match candidate
|   |     NO  -> require brand known both sides, size reliable both sides,
|   |            variants non-conflicting/known enough, pack compatible
|   |            |-- all pass with high deterministic score
|   |            |     -> create product_match_candidates status=candidate
|   |            |        (never confirmed; manual review required)
|   |            `-- any critical field missing/unknown
|   |                  -> create low-confidence candidate only if useful for review,
|   |                     else leave unmatched
|   `-- Same retailer duplicate? -> dedupe listing/offer, not canonical across retailers
|
END: only confirmed matches are eligible for cross-retailer comparison.
```

### 6.5 Candidate matching details

- `product_match_candidates` stores `listing_id`, `canonical_product_id` (when a target exists), `score`, `method`, `reasons`, `status` (`candidate`, `confirmed`, `rejected`), reviewer fields when reviewed.
- A deterministic score may be recorded for ordering review, but the score never converts a candidate to confirmed. Reasons must list the matching fields and any missing fields.
- A no-GTIN candidate requires: brand known on both sides and equal; reliable size/unit equal after exact conversion; no variant conflict; pack compatible; product noun/token evidence strong. Missing brand or size → no automatic candidate confirmation; at most low-confidence review candidate.
- Same-retailer duplicate offers (same listing, same promotion fingerprint) are deduped at write time. Two different offers on one listing can exist (for example a member price and a universal sale); they are separate promotions and must not be averaged into one price.
- A single accepted GTIN-backed listing can seed a canonical product. Do not create a second canonical product for the same valid GTIN and compatible identity. Cross-retailer comparison starts only after a second confirmed equivalent listing exists.
- Unmatched listings remain valid catalog listings. They are excluded from cross-retailer comparisons until confirmed.

### 6.6 Manual review of matches

- Reviewer must inspect both listings' titles, brands, sizes/units, variant wording, pack configuration, GTIN/evidence, and category hints. If either listing lacks source evidence, do not confirm.
- Reviewer records `reviewed_by`, `reviewed_at`, `review_notes`, and decision (`confirmed` or `rejected`) on the match candidate.
- Confirming sets `retailer_listings.match_status = 'confirmed'`, `match_method = 'manual_review'`, and `canonical_product_id`; updating the listing and candidate happens in one transaction. Rejecting leaves the listing unmatched (or `candidate` if another target exists).
- Confirmed matches are auditable. A later discovered error must use a controlled merge/split correction with new match candidate/audit entry; never silently rewrite historical observations or promotions.
- No admin UI in V1; use a controlled operator path. This tool is an open decision.

### 6.7 Duplicate detection summary

| Duplicate type | Detection | Action |
| --- | --- | --- |
| Same listing retry | `(retailer_id, location_id, source_key)` or external ID unique. | Reload existing listing; do not duplicate. |
| Same price observation retry | `(collection_run_id, listing_id)` unique. | Reload; no second observation. |
| Same promotion retry | `(collection_run_id, listing_id, fingerprint)` unique. | Reload; no second promotion. |
| Same product/offer across runs | Same fingerprint/source offer key in a new run. | New run row for append-only history; lifecycle marks older offer superseded/expired; no duplicate current card. |
| Same GTIN, compatible identity | Valid GTIN match. | Same canonical product; separate retailer listings. |
| Same GTIN, conflicting identity | GTIN conflict. | No merge; manual review/flag; keep listings separate. |
| Same retailer external ID, conflicting identity | Key conflict. | Do not overwrite; separate/review; mark `unverified` if unclear. |
| Same canonical product at different locations | Canonical link with location-specific listings. | Keep listings/prices separate; compare only at selected locations. |

---

---

## 7. Provenance and evidence handling

### 7.1 Provenance required per record

Every accepted record must be traceable to the source and snapshot that justified it. “As applicable” means a structured feed has an artifact and field-path evidence but no page, while a document flyer has an artifact and page reference.

| Record | Required trace | Notes |
| --- | --- | --- |
| `extraction_candidates` | `collection_run_id`, `source_id`, `retailer_location_id`, `artifact_id`, `page_id` (page sources), `extraction_attempt_id`, `candidate_key`, source evidence, validation result. | Created by extraction; accepted after validation. Retained for catalog audit. |
| `retailer_listings` | Creation trace through accepted `extraction_candidates.listing_id` → run, source, artifact, page, attempt, candidate, location; `first_seen_at` and `last_seen_at`. | Current schema has no direct run/artifact columns on listings. Do not delete accepted candidates while they are the listing's provenance record. Add direct provenance only in a later schema decision if needed. Identity fields stay immutable once offers exist. |
| `price_observations` | Run, listing, source, location, artifact, page (if any), extraction attempt, extraction candidate, observed time, field evidence. | Direct provenance fields from DC3.2. Insert only for a usable regular price. No updates. |
| `promotions` | Run, listing, source, location, artifact, page (if any), extraction attempt, extraction candidate, observed time, source URL, field evidence, fingerprint. | Direct provenance fields from DC3.2. If linked to regular price, `regular_price_observation_id` must be a reliable observation from the same listing/location/run context. |
| Match record / `product_match_candidates` | Listing ID(s), canonical product ID, method, reasons, reviewer/time when manual. | Reasons must name the identity fields used and missing/conflicting fields. The match traces back through the listing's accepted candidate evidence; no independent source fetch. |
| Saved collection item | Copies values plus source/run/artifact/candidate IDs, attribution, location, data-as-of time, reliability flags, and conditions. | Snapshot remains stable if catalog changes. Permission removal follows DC3.3 redaction/removal, not normal catalog updates. |

### 7.2 Provenance validation rules

1. Candidate, artifact, page, attempt, run, source, retailer, authorization, and location must agree. A page from another artifact, a run from another source, or a location outside the authorization is a hard `rejected` provenance failure.
2. For structured feeds, evidence must be a real field path/value from the stored artifact payload; for documents, evidence must be a short quote/field locator and page/region from that page. Do not attach evidence from another run or another page.
3. The extraction attempt must belong to the same artifact/page/model version recorded on the candidate. The run's authorization must permit the action at validation time; a revoked permission stops the write even if the artifact is valid.
4. The regular price evidence must identify the regular/original price for the same item and basis. It cannot be the sale price, another product's price, a footer footnote, or a different unit.
5. Store only bounded evidence in PostgreSQL: short quotes, field paths, page/record locators, optional coordinates. Raw payloads, full page text, and raw model output stay out of database metadata/logs (DC3.4 retention rules).
6. Snapshots copy the provenance available at save time. A later catalog cleanup does not rewrite the snapshot except under the explicit removal/redaction policy.

### 7.3 Incomplete or contradictory evidence

| Case | State/action | Catalog effect |
| --- | --- | --- |
| Optional field (brand, category, image, description) has no evidence. | Leave the field null; do not invent it. | Candidate may be accepted if hard fields pass. No automatic identity match on the missing field. |
| Required identity/price/condition/date evidence missing. | `unverified` if it may be recoverable by review; `rejected` if provenance links are mismatched/invalid. | No catalog write. |
| Page/record reference does not exist or belongs to a different artifact/run. | `rejected` (`provenance_mismatch`). | No catalog write. |
| Title evidence and price evidence disagree (for example quote says `2.99` but candidate says `1.99`). | `rejected` or `unverified` (`evidence_conflict`); never silently choose one. | No catalog write. |
| Regular price conflicts with sale price or applies to a different size/condition. | Do not create a reliable observation/savings link. If the sale itself is valid, accept without savings; if the printed values are impossible for the same item, `rejected` for review. | Listing/promotion may be written without verified savings only when the sale passes; otherwise no write. |
| Same item has two contradictory candidates from one snapshot. | Mark both conflict `unverified` unless they are explicitly distinct offers (different type/conditions/tag). | Do not publish conflicting prices as one current offer. |
| Date evidence missing for a document flyer. | `unverified` (`validity_ambiguous`). | No catalog write. |
| Evidence was removed or permission revoked after acceptance. | Apply DC3.3 removal/suspension policy; read-time permission check hides it immediately if required. | Do not delete history outside the approved removal path; do not publish. |

**Rule:** contradictory evidence never gets a “best guess” from a model or confidence score. Resolve through manual review with source evidence; otherwise withhold or reject.

---

## 8. Catalog write rules

### 8.1 Preconditions and transaction

A catalog write runs only after the candidate passes validation and is intended to become `accepted`. All catalog effects happen in **one database transaction** with the candidate update:

1. Re-check source authorization/action and run lease inside the transaction.
2. Resolve or create `retailer_listings` by `(retailer_id, location_id, source_key)`. Create a new listing only when no compatible listing exists.
3. Insert or refresh the listing's descriptive fields and `last_seen_at` for an existing compatible listing; do not overwrite identity fields (see 8.2).
4. Insert a regular-price observation only when a usable, comparable regular price exists and is reliable. Conflict on `(collection_run_id, listing_id)` means reuse the existing observation.
5. Insert the promotion with deterministic `fingerprint` and all conditions, dates, reliability flags, and provenance. Conflict on the current run key means reuse the existing row.
6. Update the candidate to `accepted` with `listing_id` and clear/record validation messages. Only now is the candidate accepted.
7. Run conservative matching and create/update a match candidate if required. Do not confirm a no-GTIN match automatically.
8. Update run counters using actual inserted/updated outcomes; do not double-count retries.

If any step fails, roll back the full transaction. The candidate remains `pending` (or no row exists if the worker crashed before commit); retry the same deterministic keys. Old catalog data stays untouched. Do not write a partial listing without its promotion, or an accepted candidate without its catalog rows.

### 8.2 Listing write rules

- **Identity fields:** retailer, location, source key, external ID, GTIN, size/unit, pack configuration. These are immutable once catalog offers exist. If a source changes identity, treat it as a new listing/source-key version and deactivate/link the old listing; do not mutate history into a different product.
- **Descriptive fields:** title display text, brand, description, category mapping, image/product URL may be refreshed from an accepted candidate if compatible and evidence-backed. Title updates must not change identity (size/variant/pack) without a new listing/review.
- **GTIN conflict:** a later candidate with a different GTIN for an existing external ID must not overwrite the listing's GTIN. Flag conflict and keep the listing separate/unverified for review.
- **Match status:** starts `unmatched`. Set `candidate` only when a match candidate exists; set `confirmed` only through the exact-GTIN auto-rule or manual review, with canonical product in the same transaction. A listing with `match_status = 'confirmed'` must have `canonical_product_id`; `candidate`/`unmatched` must not.
- **Source key:** deterministic, versioned, and derived from stable source ID/GTIN where possible, otherwise location plus normalized identity. Never use a random value that changes on retry. Record the source-key version in match/validation metadata when the rule changes.
- **Active state:** do not deactivate a listing on a partial/failed run. Deactivate only after an approved freshness/removal process; expired promotions are handled at read time, not by deleting the listing.

### 8.3 Price observation write rules

- Insert `price_observations` only when the source supplies an explicit, usable regular price for the same item/unit/basis/location and the value passes validation. If the regular price is missing or not comparable, **no row** is inserted. The candidate may keep the rejected/unreliable fact in its own fields for audit, but it is not a catalog observation.
- Required fields: listing, run, source/provenance, observed_at, regular price, currency, and `regular_price_reliable = true`. DC3.2 says a row exists only when the source gives a usable regular price. If a source supplies an explicit but unreliable/non-comparable regular price, do not insert it until an owner decision changes this rule; keep it on the candidate and set the promotion's regular link to null.
- Never update an observation's price or provenance. A correction is a new run/candidate/observation with audit notes. Existing database guards reject direct updates/deletes; only the approved administrative retention path may handle cleanup.
- A regular observation from one run is not silently reused as proof for a later run's sale. The later accepted promotion needs its own comparable observation link in the same run, or savings are shown only under an approved history rule (V1: no cross-run reuse for a new savings claim).

### 8.4 Promotion write rules

- Insert only accepted, currently valid or future-dated (not expired at validation), qualified promotions. Required: listing, run, allowed `promotion_type`, at least one sale benefit/condition, currency, dates/freshness basis, fingerprint, provenance, evidence.
- **Fingerprint:** deterministic hash of immutable offer terms after canonical serialization: listing identity/ID, promotion type, promo price, discount fields, buy/get/min quantities, min subtotal, membership flag, coupon code, normalized conditions text, valid_from/valid_until, validity_text, and price-basis/pack terms when available. Do not include run ID, timestamps, reviewer notes, or volatile confidence. A rule change bumps the fingerprint/normalization version.
- Store conditions text, validity text, membership/coupon flags, and quantities exactly as validated. Never drop a condition to make an offer look simpler.
- Link `regular_price_observation_id` only when the observation is reliable, from the same listing/location and comparable basis; set `regular_price_reliable = true` only then. Otherwise both are false/null. `promo_price` stays null for non-price offers; for multi-buy it is the bundle total per section 4.2.
- Status starts `active`; read-time checks enforce dates/freshness/conditions. Mark lifecycle `expired`/`superseded` only through allowed lifecycle updates. Never update price/terms fields; existing history guards reject them. Do not delete expired promotions outside an approved removal/retention process.
- If two different offers are valid for the same listing (for example universal sale and member price), store both as separate fingerprints. Display selection must not average them, and a member offer cannot replace a universal price. If a source gives two prices for the same universal offer with no distinction, mark conflict/unverified.

### 8.5 Idempotent retries and duplicate prevention

| Case | Key/guard | Behavior |
| --- | --- | --- |
| Duplicate extraction candidate | Unique `(collection_run_id, location_id, candidate_key)`. | Reload existing candidate; if already accepted, do not write catalog rows again. |
| Same run retry for listing | Unique `(retailer_id, location_id, source_key)` and external-ID guard from DC3.2. | Reload listing; update only compatible descriptive fields/`last_seen_at`; never create duplicate. |
| Same run retry for regular observation | Unique `(collection_run_id, listing_id)`. | Reload existing row; identical values are reused; conflicting values in the same run are rejected for review, not inserted twice. |
| Same run retry for promotion | Unique `(collection_run_id, listing_id, fingerprint)`. | Reload existing row; do not duplicate. A conflicting fingerprint for the same `source_promotion_key` in the same run is flagged, not silently published as a second offer. |
| Cross-run observation of the same offer | New run creates a new promotion row with direct run provenance; previous row gets lifecycle `last_seen_at`/`superseded_at` when replaced. | Keeps append-only history and per-run traceability. This clarifies DC3.2 section 8.3: do not mutate the old row's terms; a new run row records the new evidence. If the owner prefers reuse of one row, it is an open decision. |
| Worker crash before commit | Transaction rollback; deterministic keys unchanged. | Old catalog remains valid; retry starts from the same candidate/attempt keys. |
| Concurrent workers | One active run/source lease + unique keys. | Loser reloads result; no duplicate catalog rows or double counters. |
| Run counters | Counters derived from actual unique outcomes or conditional inserts. | Retries do not increment `items_seen/created/updated/rejected` twice. |

### 8.6 Existing database guards and snapshot behavior

- Existing checks remain mandatory: allowed promotion types; nonnegative money; discount percent in `(0, 100]`; positive quantities; nonnegative subtotal; `valid_until >= valid_from`; nonblank fingerprint; nonblank title/source key; GTIN digits; match status consistency; score/confidence in `[0,1]`; currency format; one active run per retailer; run lease/status checks.
- Append-only protections from DC3.2 apply: reject DELETE and price/terms updates on `price_observations` and `promotions`; allow only lifecycle updates to status/last_seen_at/superseded_at/updated_at. Snapshot triggers reject display-field edits after insert.
- Existing implemented schema does not yet have location-scoped listing keys or full provenance columns; migration must add the DC3.2 target constraints before this write path is enabled. In particular, the current global `(retailer_id, external_id)` unique index must become location-scoped as DC3.2 proposes, or two stores cannot have separate listings for the same SKU.
- Snapshots are copied at generation time from current accepted/qualified deals. A later price change, expiration, or match correction does not alter a saved snapshot; removal policy redacts it only under DC3.3.

---

## 9. Rejection and unverified examples

| Example | Outcome | Reason |
| --- | --- | --- |
| Title is `N/A` or blank. | `rejected` | `invalid_title`/`missing_title`. |
| Candidate says `2 for $5` but no buy quantity or condition wording. | `unverified` | Condition/quantity missing; cannot publish bundle as a single price. |
| Sale price `$3.99`, no regular price printed. | `accepted`, no savings | Sale can be valid; regular observation absent; no savings claim. |
| Sale `$3.99`, printed regular `$3.99` for the same item. | `rejected` | Contradictory/no savings; `regular_not_greater_than_sale` for review. |
| Regular price is a 90-day median or MSRP. | `unverified`/unreliable, no savings | Not a comparable regular price; do not invent savings. |
| Flyer edition ended yesterday. | `rejected` | `expired_offer`; not a current deal. |
| Flyer image has no readable date range or item dates. | `unverified` | Cannot prove current validity. |
| Member price with condition text lost during extraction. | `unverified` | Member-only price would become misleading universal offer. |
| Coupon price with no printed coupon code where a code is required. | `unverified` | `coupon_code_missing`; do not invent code. |
| GTIN `12345678` fails check digit. | GTIN null + identifier error; `unverified` if identity relies on it | Never use invalid GTIN for matching. |
| `2 x 12 oz` multipack turned into `24 oz` single package for unit price. | `unverified`/no unit price | Pack distinction would be lost; mark complex multipack size unreliable. |
| `$1.99/lb` stored as package sale price without basis. | `unverified` | `price_basis_unsupported`; per-measure price cannot use package price field safely. |
| Regular price from another store copied to this store. | `rejected`/`unverified` | Wrong location evidence; no cross-location copy. |
| Store-only item from Mundelein assigned to Buffalo Grove. | `rejected` | Store restriction conflict; `location_restriction_conflict`. |
| AI returns a plausible regular price with no printed quote. | `unverified`/`rejected` | Missing required evidence; never accepted from confidence alone. |
| Candidate page reference belongs to another run/artifact. | `rejected` | `provenance_mismatch`. |
| Regular-only listing with no sale benefit. | `rejected` | `not_on_sale`; not a deal. |
| Same GTIN but conflicting size `12 oz` vs `16 oz`. | No confirmed match; manual review/rejected candidate | Contradictory identity; do not merge. |
| Same title/brand/size without GTIN. | `candidate` match only, no auto-confirm | Uncertain match must not become confirmed equivalent. |
| `organic` vs conventional same brand/size, no GTIN. | No match/rejected candidate | Explicit variant conflict. |

---

## 10. Test cases and open decisions

### 10.1 Test cases

No tests are implemented in this document. These are required cases for the later validation milestone. Tests must use synthetic/owner-owned fixtures and no live retailer/model/database calls.

| Area | Required positive and negative cases |
| --- | --- |
| Field validation | Blank/HTML/overlong title; missing brand allowed; invalid/ambiguous units; complex multipack; GTIN checksum/leading zero/length; non-digit/external-ID conflict; currency missing/non-USD; negative/over-bound/too-many-decimal prices; $0 without “free”. |
| Dates | Explicit date range; flyer-level inheritance; item override; local timezone start/end boundary; inclusive end date; missing dates on document flyer → unverified; placeholder `9999-12-31`; future start not current; expired at validation rejected; stale API freshness rejected. |
| Conditions | Member price flagged/preserved; membership missing/ambiguous → unverified; coupon code preserved/not invented; multi-buy `4 for $5` stored as bundle total + quantity; BOGO with unclear terms → unverified; purchase limit not treated as min quantity. |
| Savings | Existing frontend cases: regular 2.99/sale 2.67 → reliable amount 0.32 and percent 11; missing regular → null savings; unreliable flag → null; regular equal/lower → rejected; multi-buy savings only with reliable regular × quantity; member/coupon savings labeled conditional. |
| Unit price | 16 oz vs 1 lb equal; fl oz vs oz not equal; count vs each not equal; missing/unreliable size → null; multipack → null; per-measure basis → unverified. |
| Normalization | Brand punctuation aliases vs non-equivalent brands; title preserves organic/flavor/pack/size tokens; whitespace/case normalization; no destructive removal; category mapping and unknown category stays null; normalization version recorded. |
| GTIN matching | Same valid GTIN + compatible brand/size/variant → confirmed; same GTIN + size mismatch → conflict; same GTIN + brand/variant conflict → conflict; missing GTIN → candidate only; one side missing brand/size/variant → not auto-confirmed; first GTIN listing seeds canonical; second confirmed listing enables comparison. |
| No-GTIN matching | Brand+size+variant+title pass → candidate (never confirmed); missing brand or size → no auto-confirm; explicit variant conflict → no match; category-only similarity → no match; manual review confirms/rejects with audit fields. |
| Duplicate detection | Same run retry for candidate/listing/observation/promotion; same fingerprint different run; same listing two distinct offers; same GTIN compatible listings; same retailer external ID conflict; same canonical across locations keeps prices separate. |
| Provenance | Missing artifact/page/attempt/candidate for accepted → fail; page from another artifact/run → rejected; evidence quote/value not found → unverified/rejected; structured field path missing; incomplete optional field stays null; snapshot retains copied provenance after catalog change. |
| Catalog writes | Atomic transaction all-or-none; crash/rollback leaves old catalog; unique conflicts reload; concurrent workers; counters not double-incremented; observation/promotion updates rejected by guard; expired promotion hidden at read time; revoked permission hides current offer. |
| State boundaries | Pending/unverified/rejected never in user queries/comparisons/snapshots; unverified never appears as verified; accepted future/expired/stale not current; accepted non-deal regular-only never enters deal list. |
| Rejection examples | Every row in section 9 has a test with expected state and error code. |

**Test rule:** for every accepted path, assert that removing or corrupting any hard required field/evidence link changes the result away from `accepted`. For every savings display, assert that missing/unreliable regular price produces null savings, matching `src/deals/dealPricing.js`.

### 10.2 Open decisions

1. **Price-basis schema gap (highest priority):** current tables have no explicit field for price basis (`per package`, `per lb`, `per oz`, `per 100 g`, bundle/per-item). How should `$1.99/lb` and similar offers be represented and compared? Proposal: keep them `unverified` in V1 until a schema decision adds price basis/unit; do not stuff it into conditions text.
2. **Multipack representation:** current columns store one `size_quantity`/`size_unit`. Add pack count/per-item size fields or keep complex multipacks unmatched/no-unit-price manually? Proposal: V1 conservative handling; decide before enabling multipack-heavy sources.
3. **Canonical GTIN storage:** `canonical_products` has no GTIN/identifier table; matching must search listing GTINs. Is a canonical identifier table or canonical GTIN field needed? Proposal: yes for a later schema milestone, without changing this document's matching rules.
4. **Unreliable explicit regular price:** should an explicit but non-comparable regular price be stored as a `price_observations` row with `regular_price_reliable = false`, or kept only on candidates? Current DC3.2 rule says row only for usable regular price; this document follows no-row. Confirm before schema work.
5. **No-GTIN matching:** confirm that no-GTIN matches are **never** auto-confirmed and always require manual review. Proposal: yes, conservative default.
6. **Manual review tooling and roles:** which controlled operator path/role approves unverified candidates and matches? No admin UI in V1; decide before pilot.
7. **Cross-run promotion rows:** confirm the clarification that each new run creates a new append-only promotion row with direct provenance, updating only lifecycle fields on the previous row. Alternative: reuse one row and update `last_seen_at`; decide with audit/retention requirements.
8. **Non-numeric offers / BOGO display:** should BOGO/coupon/member offers with no deterministic numeric price be accepted into catalog without a deal card, or stay `unverified` until an effective price policy exists? Proposal: no numeric deal card without reliable effective price; preserve only when complete and supported.
9. **Deal freshness TTL per source:** define freshness windows for API/feed vs dated flyer, and whether a valid dated flyer stays displayable if collection failed after its start. Proposal: source-specific TTL + current date range; stale/failed refresh hides rather than showing old data as verified.
10. **Category mapping (resolved in DC3.8 D3):** canonical slugs are the ten existing frontend category IDs plus `seasonal-holiday`. Legacy database slugs map to canonical slugs per DC3.8 D3. The server owns the canonical registry and reviewers version the catalog mapping rule table. Add canonical seed rows and map legacy aliases in the later migration milestone.
11. **Excluded items:** confirm whether alcohol/tobacco/age-restricted or non-grocery items are excluded by permission/policy and return `prohibited_item`.
12. **Unit-price display convention:** canonical base/rounding (per oz vs per 100 g, per count), whether unit price appears on cards, and whether it feeds ranking. Proposal: display-only after size reliability; never a verified-savings substitute.
13. **Recalculation after match correction:** define merge/split workflow and whether confirmed-list comparisons are locally recomputed or versioned when a match is corrected.
14. **Retention of rejected/unverified candidates:** set retention window aligned with DC3.2/DC3.3 audit and privacy/retention rules.
15. **Future-dated offers:** whether accepted future promotions are stored/displayed as “coming soon” or withheld from all user APIs until start. Proposal: withhold from current deals; optional scheduled view later.

### 10.3 Approved requirements vs proposed rules

| Item | Status |
| --- | --- |
| Only accepted candidates enter catalog; AI cannot publish; missing data stays missing; no invented prices/conditions. | **Approved requirement** |
| Only currently-on-sale products qualify; expired excluded; regular/sale separate; savings require reliable regular price; conditions preserved; unit price requires reliable size/unit. | **Approved requirement** |
| Unverified candidates never displayed as verified offers; conservative matching; only confirmed equivalents in cross-retailer comparison. | **Approved requirement** |
| Provenance/append-only history/idempotent writes; existing DB guards preserved. | **Approved requirement** |
| Exact field limits, error codes, canonical unit list, title/brand token rules, fingerprint contents, and match scoring/versioning. | **Proposed rule** |
| No-GTIN matches never auto-confirm; per-measure/multipack conservative handling; no cross-run reuse of regular-price proof. | **Proposed rule** |
| Current-schema gaps (price basis, multipack, canonical GTIN) handled by conservative withholding until schema decisions. | **Open decision / proposed interim rule** |

---

## 11. Files reviewed and no-implementation statement

### 11.1 Files reviewed

- `AGENTS.md`
- `docs/architecture/dc3.1-data-collection-architecture.md`
- `docs/architecture/dc3.2-database-data-model.md`
- `docs/architecture/dc3.3-source-authorization-design.md`
- `docs/architecture/dc3.4-collection-extraction-architecture.md`
- `src/deals/dealPricing.js`, `src/deals/dealCollection.js`, `src/deals/ranking.js`, `src/deals/dealFormatting.js`
- `src/preferences/preferencesData.js`
- `src/db/schema/catalog.js`
- `src/db/schema/collections.js`
- `src/db/schema/reference.js` (reference categories/retailers)

### 11.2 No implementation

No schema change, migration, validation code, matching code, catalog write code, application behavior change, dependency, deployment, commit, or push was made. No tests were run; this is a design document only. Changes remain uncommitted for owner review.

