# DC1 — Retailer Data Source Readiness Audit

**Audit date:** 2027-01-01  
**Scope:** Read-only review of Grocery Bunny's retailer research, database schema, deal-generation boundary, and frontend integration points. No scraper, adapter, application code, schema, migration, dependency, deployment, or live infrastructure was changed.

**Labels:**

- **Verified** — observed directly in official terms, official developer documentation, or the repository on 2027-01-01.
- **Existing research** — recorded in `docs/research/*.md` from 2026-12-31; not independently re-tested field by field for this audit.
- **Unknown** — not established by available evidence.
- **Assumption / decision needed** — requires owner, business, or legal confirmation.

---

## 1. Decision summary

**No retailer offers a source that Grocery Bunny can use today without permission or approval.**

Two official paths are worth pursuing, in this order:

1. **Walmart Affiliate Marketing API** — the most practical first application and the best first integration attempt, but only after affiliate approval and written confirmation for shared catalog storage, refresh, and cross-retailer display. Regular-price mapping and promotion conditions remain unresolved.
2. **Mariano's through the Kroger Partner API** — the strongest data fit for V1 because it supports store prices, regular and promotional prices, promotion dates, multi-buy fields, and catalog data. It requires a Kroger partner contract; the public Kroger API explicitly prohibits this use case.

**Best first retailer:** Walmart, as a gated pilot. Submit the affiliate application first and ask for written answers before writing any adapter. Submit the Kroger partner request for Mariano's in parallel because Kroger has better promotion data.

**Not viable now:** Target, Jewel-Osco, and Garden Fresh. Flipp FlyerKit is a possible weekly-ad partner source, but access is partner-only and Grocery Bunny's eligibility is unconfirmed. Third-party data vendors are not a safe shortcut without proof of retailer authorization.

### Ranked recommendation

| Rank | Source | Status | Why |
| --- | --- | --- | --- |
| 1 | Walmart — Affiliate Marketing API | **Viable only with written approval** | Official API with item IDs, UPC, images, sale price, ZIP pricing, and catalog offer filters. Terms restrict affiliate use, price tracking, and datafeed redistribution. No public self-serve key. |
| 2 | Mariano's — Kroger Partner API | **Viable only with a contract** | Best V1 data coverage. Public API bans database building and cross-retailer comparison. Mariano's coverage must be confirmed in the partner contract. |
| 3 | Flipp FlyerKit | **Partner-only; possible complement** | Structured weekly-ad data across banners, including Jewel-Osco and the original four. Access tokens come from Flipp, and multi-merchant eligibility for Grocery Bunny is unknown. Not a full store-catalog source. |
| 4 | Target — affiliate Merchandiser Datafeed / partner API | **Not recommended now** | No public API. Partner portal is gated. Website terms prohibit scraping and database building. Datafeed field coverage for promotions and location pricing is unverified. |
| 5 | Jewel-Osco (Albertsons) | **Not recommended now** | Public site and weekly ad exist, but Albertsons terms prohibit scraping, commercial use, and database building. No public product API found. Affiliate programs provide links, not a data feed. Not an original V1 retailer. |
| 6 | Garden Fresh Market | **Not recommended** | Image-only, currently stale weekly PDF; no API; no UPC, product URL, or per-item image; terms and robot file prohibit automated collection. Only a direct written feed agreement would work. |
| 7 | Third-party data vendors | **Not recommended without rights review** | Products exist, but retailer authorization is unclear and several rely on public-page collection, Flipp feeds, or crowd data. Buying data does not remove retailer-terms risk. |

---

## 2. What the repository is ready for

### Already in place

- **Catalog separation:** `canonical_products`, `retailer_listings`, and `product_match_candidates` in `src/db/schema/catalog.js` and migration `0002_catalog.sql`.
- **Listing identifiers and content:** `source_key`, `external_id`, `gtin`, title, brand, description, category, size, image URL, product URL, and active state.
- **Collection-run coordination:** `catalog_collection_runs` has status, retry counts, lease and heartbeat fields, and a partial unique index allowing only one queued or running run per retailer (`src/db/schema/collections.js`, migration `0003`).
- **Price history:** `price_observations` stores regular price observations and rejects direct updates or deletes through database triggers (migration `0007`).
- **Promotions:** `promotions` stores type, promo price, discounts, quantity rules, membership flag, coupon code, conditions text, validity dates, status, source URL, and a fingerprint (`src/db/schema/collections.js`, migration `0004`).
- **Generation isolation:** `deal_generation_requests`, per-retailer outcomes, and `generated_collections` support one retailer failing without blocking others.
- **Display snapshots:** `generated_collection_items` keeps retailer name, product name, image URL, prices, promotion text, validity dates, and observation timestamps so saved results retain what was shown.
- **Freshness setting:** `retailers.catalog_fresh_for_minutes` defaults to 1,440 minutes (24 hours).
- **Frontend boundary:** `src/deals/dealGenerationService.js` returns a collection shape the UI already consumes. It explicitly says a real backend request can replace it. The UI supports unreliable or missing regular prices through `regularPriceReliable` and `dealPricing.js`.
- **Originals preserved:** all five earlier research reports remain unchanged.

### Gaps that block real collection

| Gap | Evidence | Why it matters |
| --- | --- | --- |
| **No location model** | No `retailer_locations` table and no location or ZIP columns on listings, price observations, promotions, or collection runs. `docs/database-architecture-review.md` already flagged this as an open decision. | Every evaluated retailer has location-dependent prices or promotions. A price without a store or ZIP is not a verified local price. |
| **No source or rights metadata** | `retailers` has no source type, license status, attribution text, allowed-use flags, or terms reference. | The app cannot show whether a retailer is live, sample-only, or approved for sharing, caching, or comparison. |
| **No collection source mode or attribution snapshot** | Collection runs store trigger but not adapter name, source mode, or terms version. | Hard to audit where data came from or which permission covered it. |
| **Category IDs do not match** | DB seeds use `meat`, `frozen`, and `holiday`; frontend uses `meat-seafood`, `frozen-foods`, `household-essentials`, and `personal-care`. | Backend listings must be mapped before they can render and filter correctly. |
| **Retailer list is static** | `RETAILER_OPTIONS` in `src/preferences/preferencesData.js` has only the four original retailers. | Adding Jewel-Osco or another banner needs frontend and seed changes; adding it is a scope change. |
| **No live backend integration** | No retailer adapter, backend HTTP endpoint, or Inngest worker was found in `src/`. The frontend still generates local fixtures and stores preferences and saved collections in browser storage. | The schema exists, but no live collection path is implemented. |
| **Stale configuration comments** | `.env.example` mentions `DEALS_SOURCE=live`, store adapters, and a `503 SOURCE_UNAVAILABLE` response. No such adapter code exists in the current repository. | Operators could think a live path exists when it does not. |
| **Promotion presentation is simplified** | The frontend deal shape carries a single `promotion.condition` string, while the schema supports structured quantities and discounts. | Quantity, member, and coupon conditions must be mapped carefully so the UI does not hide material terms. |

**Open decision before any adapter work:** choose a fixed, disclosed store or ZIP per retailer for V1, or approve a retailer-location model and store selection. The existing database assumes retailer-level catalogs; current retailer evidence does not support a nationwide price.

## 3. Source evaluation at a glance

| Source | 1. Access | 2. Automated / commercial use | 3. Data fields | 4. Location pricing | 5. Cache / history / shared display | 6. Cost / approval | 7. V1 fit |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Walmart Affiliate API** | Official API; approved affiliate and Impact Radius publisher ID required | Affiliate advertising use only; no price tracking or alerting; written approval needed for catalog, history, comparison | Name, brand, images, UPC, category, sale price, msrp. `strikeThroughPrice` seen in sample; promo conditions and end dates not documented | Yes — ZIP or store ID; default San Bruno; store ID needs extra business approval | Not granted without written approval; 24-hour accuracy duty | No published fee found; affiliate approval, signature auth, daily call limits | **Conditional** — first application; verify price and promotion fields |
| **Mariano's (Kroger Partner API)** | Public API self-serve, but use is prohibited; partner contract required | Public API bans comparison and database building; partner contract must grant rights | Rich catalog and price fields; store pricing, promo dates, multi-buy fields reported via partner APIs | Yes — `filter.locationId` required for price | Partner contract must grant history, caching, and cross-user display | Public API free with limits; partner commercial terms and approval unknown | **Conditional** — best data, slower gate; confirm Mariano's coverage |
| **Flipp FlyerKit** | Partner-only; token from Flipp contact; not self-serve | Intended for merchant and publisher apps; Grocery Bunny eligibility and multi-merchant scope unknown | Flyer products, brand, image, SKU where present, current and original price, validity dates, categories, disclaimers | Flyer/store context; coverage varies by banner | Must be granted by Flipp contract; caching and comparison rights unknown | Cost unknown; approval from Flipp; some features need special tokens | **Conditional complement** — weekly ads only; no full catalog regular price |
| **Target** | Partner portal gated; no public API | Scraping and commercial database collection prohibited; approved affiliate datafeed only | Merchandiser Datafeed: TCIN, price, description, product content; promotion and location field coverage unverified | Prices vary by store; datafeed location behavior unverified | Datafeed cannot be used on unapproved sites or redistributed; caching unclear | Cost unknown; partner and affiliate approval | **Not recommended now** — field and access gaps |
| **Jewel-Osco (Albertsons)** | Public website and weekly ad; no public product API found | Terms prohibit scraping, extraction, database building, commercial use, and non-UI access without written approval | Public pages show name, brand, image, size, sale price, original price, unit price, sale end date, clipped offers | Yes — store or ZIP selector | Prohibited absent written agreement; forU offers are account- and store-specific | Direct agreement unknown; affiliate programs are links only, not data feeds | **Not ready** — outside original scope; direct agreement needed |
| **Garden Fresh Market** | Public flyer page; no API | Terms and `robots.txt` prohibit automation, data mining, and deal aggregation | Image-only PDF: item names, sale prices, dates, some size/brand; no UPC, product URL, per-item image, or category | Two stores; flyer is store-specific | Not permitted absent written agreement | Free public page; approval for a feed unknown | **Not recommended** — stale flyer and no structured feed |
| **Third-party vendors** | Commercial access varies | Retailer authorization not established; several rely on scraping, Flipp, or crowd data | Varies; often product and promotional prices | Varies | Depends on vendor claims; rights and indemnity unverified | Paid trials and contracts vary | **Not recommended** until rights and field coverage are proven |

---

## 4. Retailer findings

### 4.1 Walmart — ranked 1, conditional first integration

**Access.** Public Walmart pages are visible, but automated collection must not use them because bot protection and terms block it. The only official machine path found is the **Walmart Affiliate Marketing API** through Walmart I/O and the Impact Radius affiliate program. It requires affiliate acceptance, a publisher ID, and signed requests. Existing research reports 5,000 calls per day; search returns 25 items per page and reaches the top 1,000 results; item lookup accepts up to 20 IDs. These limits must be rechecked on the approved account.

**Automation and commercial use.** The affiliate terms are limited to advertising Walmart products. The 2026 terms prohibit price tracking or price alerts, require current accurate pricing, and restrict price data to what Walmart provides. Caching, price history, cross-retailer comparison, and cross-user display are **not clearly granted** for Grocery Bunny's use. The project needs written confirmation from Walmart or the affiliate program before storing or comparing Walmart prices.

**Fields.** Verified API documentation describes item ID, name, brand, UPC, category path, description, images, `salePrice`, `msrp`, stock, and offer flags such as clearance. The Product Lookup sample includes `strikeThroughPrice`, but the reviewed documentation does not explain whether it is a reliable regular, was, or unit price. Promotion conditions and end dates are not documented in the reviewed API. Existing research found catalog filters for rollback and clearance; confirm whether those flags are real, current promotions.

**Location.** Product Lookup accepts `zipCode` or `storeId`; if neither is sent, it defaults to San Bruno, California. Store ID use needs extra business approval. Grocery Bunny must always send an explicit Illinois ZIP or approved store ID and store that context with every observation.

**Caching, history, and sharing.** Not permitted without written approval. Walmart's 24-hour accuracy expectation also means refreshed data must be at most 24 hours old.

**Approval and cost.** Affiliate approval is required; no separate API fee was found. There is no self-serve production key.

**V1 fit.** **Conditional, best first attempt.** Apply now, but build nothing until Walmart confirms in writing: (a) Grocery Bunny can store Walmart data in a shared database; (b) cached display and price history are allowed; (c) cross-retailer comparison is allowed; (d) Illinois grocery coverage and ZIP pricing; (e) what `strikeThroughPrice` means; (f) whether promotion labels, conditions, end dates, and image caching are available. If Walmart refuses shared catalog or comparison use, stop this path.

### 4.2 Mariano's — ranked 2, best data if Kroger approves

**Access.** Mariano's is a Kroger banner. Kroger's public Products and Locations APIs are self-serve, but their acceptable-use terms do not allow Grocery Bunny's use. Access for a deal-comparison product with stored history must go through a **Kroger partner agreement**. Existing research documents a partner request process and partner APIs; current terms and coverage were rechecked on 2027-01-01.

**Automation and commercial use.** Kroger's public API rules explicitly prohibit comparing products or prices among other retailers and systematically gathering API responses into a database. The consumer website terms also prohibit scraping. The public API must not be used as a back door. A signed partner contract must expressly permit shared catalog storage, cross-retailer comparison, commercial use, caching, and history.

**Fields.** The Public Products API provides product names, UPC, images, categories, and price when a location is supplied. Existing research reports that partner APIs add catalog status, inventory, promotion identifiers, promotion dates, and multi-buy fields. Promotion conditions, digital coupon rules, club offers, and image rights still need field-by-field confirmation in the contract.

**Location.** Prices require a Kroger location ID. A fixed Mariano's store must be chosen for V1, or a store-selection design must be approved.

**Caching, history, and sharing.** Public API access cannot create a database; therefore history, caching, and shared display are allowed only if the partner contract grants them.

**Approval and cost.** Public API limits reported earlier are 10,000 Products calls and 1,600 Locations calls per day. Partner pricing, SLAs, approval time, and production review are unknown.

**V1 fit.** **Conditional, strongest product data.** Confirm that Mariano's stores are covered by the partner agreement and that the contract permits Grocery Bunny's exact model, including price history and display alongside other retailers. Start this application in parallel with Walmart because it has the best chance of satisfying all V1 savings fields.

### 4.3 Target — ranked 4, not ready

**Access.** No public product or price API was found. Target's partner portal is gated. The relevant official path is the **Merchandiser Datafeed** available to approved affiliates through Target's affiliate network (Impact). Website access and consumer pages are not an API substitute.

**Automation and commercial use.** Target's website terms prohibit data extraction, scraping, database building, commercial collection, and unauthorized automated agents, with narrow exceptions for approved agents. Affiliate terms limit use of the datafeed to approved sites and prohibit redistribution. No scraping or headless browsing is permitted.

**Fields.** Existing research and Target affiliate documentation show that the Merchandiser Datafeed includes TCIN, price, product description, and product content. It is not verified whether the datafeed includes promotion conditions, sale end dates, Circle offers, or regular-price history. Target's “Was” price can be a 90-day median rather than a verifiable recent regular price, and sale weeks are generally Sunday through Saturday. Circle offers may be personalized.

**Location.** Target prices vary by store and may depend on fulfillment method. Datafeed location behavior and ZIP support must be confirmed with the affiliate network before designing ingestion.

**Caching, history, and sharing.** Datafeed use is limited to approved sites; redistribution is prohibited. Caching, historical storage, and cross-retailer comparison are not established.

**Approval and cost.** Affiliate and partner approval are required. Commercial terms, rate limits, and costs are unknown.

**V1 fit.** **Not recommended now.** Revisit only if Target or the affiliate network confirms datafeed access for Grocery Bunny and answers location, promotion, history, and comparison questions in writing.

### 4.4 Jewel-Osco (Albertsons) — ranked 5, not ready and outside original scope

**Access.** Jewel-Osco is an Albertsons banner. Its public website, weekly ad, product pages, and forU loyalty program are visible to shoppers, but **no public product or price API was found**. Albertsons Media Collective offers an advertiser campaign-measurement API, not a product catalog. Flipp carries Jewel-Osco weekly ads, and affiliate listings exist through third-party networks; those provide marketing links, not a product or price feed. Jewel-Osco is not one of the four original V1 retailers, and the seed data contains no Jewel-Osco row.

**Automation and commercial use.** Albertsons' Terms of Use prohibit data extraction, scraping, mining, systematic database creation, collection of product listings, descriptions, prices, or images, automated crawlers, and non-UI access without prior written approval. Commercial use also requires prior written approval. Public visibility is not permission.

**Fields.** Public product pages checked on 2027-01-01 showed product name, brand, image, size, sale price, a sale-valid-through date, “Your Price,” “Original Price,” unit price, and clipped multi-buy offers such as “Save 10% when you buy 4 or more.” The weekly ad requires a chosen store (the check showed 2940 N Ashland Ave, Chicago, IL 60657). forU offers are personalized to the signed-in account and store. None of this can be collected automatically under the current terms.

**Location.** Strongly location-specific: the weekly ad and product pages use the selected store or ZIP, and loyalty offers can vary by account and store.

**Caching, history, and sharing.** Not permitted absent a written agreement with Albertsons or an authorized data partner.

**Approval and cost.** A direct written Albertsons agreement or approved partner feed is required; terms and cost are unknown. Affiliate network membership does not grant catalog or price reuse rights.

**V1 fit.** **Not recommended.** Keep Jewel-Osco out of V1 unless the owner deliberately adds it and obtains a written Albertsons data agreement or a Flipp/partner license that covers the exact use.

### 4.5 Garden Fresh Market — ranked 6, not recommended

**Access.** Garden Fresh publishes a weekly flyer page, but no API or structured feed exists. On 2027-01-01 the page still linked the expired `GFM-Ad-12_23.pdf` with sale dates 12/23/26–12/29/26. The chain has two locations, Buffalo Grove and Mundelein. Online ordering is powered by Homesome.

**Automation and commercial use.** Existing research found terms prohibiting automation, robots, data mining, and deal aggregation, and `robots.txt` disallowing the flyer PDF path. The stale flyer does not change those restrictions.

**Fields.** The flyer is image-only. It can show item names, sale prices, some sizes and brands, and a date range. It does not provide UPC, SKU, product URLs, per-item images, categories, or dependable regular prices. Promotion conditions are image text and must be read manually.

**Location.** The flyer is store-specific, but there is no store-level API or location key to attach to prices.

**Caching, history, and sharing.** Not permitted without direct written permission. Extracting flyer content into a comparison database is exactly the use the terms restrict.

**Approval and cost.** Only realistic path is a written agreement with Garden Fresh for a structured feed or explicit use permission. Cost and feasibility are unknown.

**V1 fit.** **Not recommended.** Manual entry is not a sustainable V1 data source, and expired flyers would violate freshness rules.

### 4.6 Flipp FlyerKit — ranked 3, possible weekly-ad partner

**Access.** FlyerKit is a partner API for merchant and publisher apps, not a self-serve public API. The 2027-01-01 Flipp v4 documentation states that an access token is issued by a Flipp account manager or technical contact, and that separate permissioned tokens are used for different capabilities. Some capabilities, such as future publications, need a special token. Existing research found that Flipp's consumer site carries weekly ads for the four original retailers and Jewel-Osco, but FlyerKit eligibility for a multi-retailer comparison app is not established.

**Automation and commercial use.** FlyerKit is designed to distribute authorized flyer content to approved merchant or publisher applications. Access and use are governed by Flipp's token permissions and contract. Grocery Bunny must not assume that a consumer flyer being visible means FlyerKit access is available for all banners. Before using it, obtain written confirmation that Grocery Bunny qualifies, which merchants are included, and whether cross-retailer display and comparison are allowed.

**Fields.** Flipp v4 documentation lists endpoints for publications, pages, highlights, categories, products, stores, FSA, coupons, and copyright data. Existing research and v4 coverage indicate flyer item fields include name, brand, image, SKU where present, current and pre-discount price, validity dates, category, and disclaimers. FlyerKit covers weekly-ad items, not a complete store catalog. It does not reliably provide regular shelf price for items outside the flyer, and promotion conditions may be free text or disclaimers.

**Location.** Flyer coverage and store selection vary by banner and postal code, store, or FSA. Location keys must be mapped to each retailer.

**Caching, history, and sharing.** The token grants API access but does not by itself grant perpetual storage, price history, or cross-user comparison rights. These must be explicit in the Flipp agreement. The v4 documentation also lists a copyright endpoint, which signals that image and content rights need attention.

**Approval and cost.** Approval is through a Flipp contact; cost, quotas, and partner terms are unknown.

**V1 fit.** **Possible complement, not a complete V1 source.** It could add weekly-ad coverage for several banners if Flipp approves Grocery Bunny and the exact use. It cannot supply a full regular-price catalog, and its partner gate is not simpler than Walmart or Kroger. Pursue only after confirming eligibility and data rights.

### 4.7 Other flyer and data providers — not recommended as a shortcut

These vendors were identified in existing research or current searches. None has established retailer authorization for Grocery Bunny's use, and no vendor contract or field test was performed.

| Provider type | Examples reviewed | Finding |
| --- | --- | --- |
| Grocery promotion APIs | AZ Labs Grocery API | Vendor markets multi-retailer promotions. Its documentation reportedly uses official Kroger credentials only when supplied; otherwise it relies on weekly-ad/Flipp-style feeds and crowd-sourced open price data. Retailer permission for commercial reuse is not established. |
| Grocery data licensing | ShopSavvy, Datasembly | Vendor products exist for product and price data, but retailer authorization, price-history rights, field coverage, and cost are unverified. Do not assume a license passes through rights to compare or display data across users. |
| Scraping APIs and datasets | Bright Data, Scavio, RedCircle and similar | These can technically collect public pages, but buying collected data does not override retailer terms that prohibit scraping, database building, or commercial reuse. Several expressly target retailer sites. Not acceptable without written retailer authorization or a clear licensed feed. |
| Retail media APIs | Albertsons Media Collective | Campaign measurement and advertising API, not a store product or price catalog. Not a Grocery Bunny data source. |
| Affiliate networks | CJ, Impact, FlexOffers and similar | Provide tracking links and affiliate reporting. For Jewel-Osco, no product or price feed rights were verified. They do not grant permission to scrape or reuse retailer catalog data. |

**Rule:** a third-party vendor must provide written evidence of retailer authorization, specific field and location coverage, caching and history rights, cross-retailer display rights, update frequency, and indemnification. Until then, vendor data is not a V1 path.

---

## 5. Existing research that needs verification

The earlier research remains largely consistent with the current evidence. These items are outdated, incomplete, or time-sensitive and need rechecking before implementation:

1. **Flipp FlyerKit version.** Earlier notes cite v3.0. Flipp now documents v4.0 with updated permissions, categories, future publications, and token behavior. v3 tokens no longer work in v4. Confirm current onboarding and whether Grocery Bunny can get multi-merchant access.
2. **Walmart regular-price field.** Earlier reports say Walmart has no clear regular-price mapping. The current official Product Lookup sample includes `strikeThroughPrice`. Its meaning is undocumented. Verify it with an approved key and written confirmation before relying on it.
3. **Walmart terms and limits.** The affiliate terms reviewed are dated June 2026 and include price-tracking restrictions, accurate-price duties, and data-source limits. Recheck at application and confirm 2026 terms still apply; confirm current daily limits and store-ID approval.
4. **Garden Fresh flyer cycle.** On 2027-01-01 the weekly flyer page was still showing the expired 12/23/26–12/29/26 PDF. Recheck whether a new flyer appears and whether a feed or permission is offered. Do not treat a later flyer as authorization.
5. **Target partner and affiliate terms.** Target's gated partner terms, approved-agent rules, datafeed fields, and sale-price rules change. Recheck at application. The “Was” price may be a 90-day median, which affects savings claims.
6. **Kroger partner coverage.** Confirm that Mariano's is covered by the partner agreement, that partner APIs include promotion conditions and dates, and that Grocery Bunny's comparison, history, and caching use is allowed. Recheck public acceptable-use terms at contract time.
7. **Albertsons/Jewel-Osco terms and APIs.** Terms reviewed 2027-01-01 prohibit scraping and database building. Recheck before any conversation with Albertsons or Flipp. No public product/price API was found; confirm whether an authorized partner feed exists.
8. **Store and ZIP assumptions.** All four original retailers and Jewel-Osco have location-dependent pricing. Earlier research noted this but did not choose a V1 location model. Pick a store/ZIP design before collection.
9. **Repository live-mode claims.** `.env.example` language about live adapters does not match the current code. This is a repository documentation issue, not retailer research; fix before implementation.
10. **Prices, fees, and rate limits.** Every limit in the earlier research is a snapshot. Reconfirm on the approved developer accounts.

## 6. Permissions checklist

Before any live adapter is built, each chosen source needs written answers to the same questions:

**Use rights**

- Can Grocery Bunny collect the data automatically?
- Can the data be used commercially in a consumer deal app?
- Can Grocery Bunny store a shared catalog in its own database?
- Can Grocery Bunny store historical prices and compare changes over time?
- Can Grocery Bunny compare this retailer with other retailers in one view?
- Can Grocery Bunny show the data to all users, including signed-out users?
- Can saved collections keep snapshots of prices and promotions?
- Can product images be cached, resized, or hotlinked? For how long?
- Can promotion text, disclaimers, and conditions be reproduced?

**Operations**

- What stores, banners, and ZIP codes are covered?
- How often must prices be refreshed, and what happens if data is stale?
- Which products are excluded, especially alcohol, tobacco, prescriptions, or age-restricted goods?
- What are the API rates, quotas, costs, and support terms?
- What attribution, affiliate disclosure, or disclaimer is required?
- What must happen to stored data when the agreement ends?
- Who is the written contact that can authorize exceptions?

**Method constraints**

- Do not bypass access controls, CAPTCHAs, authentication, or bot protections.
- Do not collect by browser automation, scraping, or hidden mobile endpoints.
- Do not treat a public webpage, consumer API key, affiliate link, or third-party data purchase as permission for catalog reuse.
- Do not invent regular prices, promotion conditions, or expiry dates. Store unknown as unknown.

### Permissions required by source

| Source | Required permission |
| --- | --- |
| Walmart | Approved affiliate account and publisher ID, plus written confirmation of catalog storage, price history, cross-retailer display, and promotion field use. Store ID use needs separate business approval. |
| Mariano's | Kroger partner contract covering Mariano's stores and Grocery Bunny's comparison, caching, history, and commercial use. |
| Flipp FlyerKit | Flipp account-manager approval and token; written terms covering Grocery Bunny's publisher role, allowed merchants, storage, images, and comparison. |
| Target | Target or Impact affiliate approval and Merchandiser Datafeed access, with written confirmation for location, promotions, history, and comparison. |
| Jewel-Osco | Direct written Albertsons agreement or authorized partner feed covering automated collection, commercial use, and shared display. |
| Garden Fresh | Direct written Garden Fresh agreement for a structured feed or explicit use permission. |
| Third-party vendors | Contract plus written proof of retailer authorization and indemnity; otherwise do not use. |

---

## 7. Missing information and open questions

### External unknowns

| Source | Missing information |
| --- | --- |
| Walmart | Whether Grocery Bunny will be approved; exact meaning of `strikeThroughPrice`; whether regular price is returned for grocery items; whether rollback/clearance flags include conditions and dates; Illinois store/ZIP coverage; whether caching, history, comparison, and image use are allowed; current rate limits. |
| Mariano's / Kroger | Whether Grocery Bunny qualifies as a partner; whether Mariano's is covered; contract cost and approval time; promotion conditions, dates, multi-buy fields, and image rights; caching and comparison rights. |
| Flipp | Whether Grocery Bunny qualifies; which merchants can be accessed; whether multiple banners can appear in one data set; history, image, comparison, and pricing terms. |
| Target | Whether Grocery Bunny can get affiliate datafeed access; datafeed field list; location behavior; promotion and Circle coverage; caching and history rights; costs. |
| Jewel-Osco | Whether an authorized Albertsons feed or partner program exists for this use; costs and terms. |
| Garden Fresh | Whether the retailer is willing to provide a structured weekly feed; cost and format. |
| Third-party vendors | Retailer authorization, license scope, source method, field coverage, freshness, and indemnity for any vendor considered. |

### Internal decisions needed

1. **Location scope.** Pick one fixed store or ZIP per retailer for V1, or approve a `retailer_locations` model and a store-selection flow. Do not collect locationless prices.
2. **V1 scope.** Keep V1 to one retailer, or require multi-retailer comparison before launch? Walmart and Kroger approvals may answer this.
3. **Jewel-Osco.** Decide whether to add a fifth retailer. It is not in the current seed or frontend options and would need a separate agreement.
4. **Regular-price policy.** Decide how the UI labels a deal when a source gives only a sale price and no reliable regular price. The current frontend can mark `regularPriceReliable` false; the backend must preserve that state.
5. **Ownership.** Name the person who will submit affiliate/partner applications, handle legal review, and own the written permission record.
6. **Data model changes.** Approve location and source-rights schema work before any adapter implementation.
7. **Frontend alignment.** Approve category mapping between database seeds and frontend filters, and any new retailer additions.

---

## 8. Sources checked

### Official sources checked on 2027-01-01

- Walmart I/O — Affiliate Product Lookup documentation: <https://walmart.io/docs/affiliates/v1/product-lookup>
- Walmart affiliate terms and program pages reviewed in `docs/research/retailer-walmart.md` (terms last updated June 2026). Recheck at application.
- Kroger — Acceptable Use of Public APIs: <https://developer.kroger.com/documentation/public/getting-started/acceptable-use>
- Kroger developer portal and partner documentation reviewed in `docs/research/retailer-marianos.md`.
- Jewel-Osco — Weekly Ad: <https://www.jewelosco.com/weeklyad/>
- Jewel-Osco product pages checked through official site search snippets on 2027-01-01.
- Albertsons Companies — Terms of Use: <https://www.albertsonscompanies.com/policies-and-disclosures/terms-of-use>
- Flipp FlyerKit v4.0 documentation: <https://api.flipp.com/flyerkit/v4.0/documentation>
- Garden Fresh Market — Weekly Flyer: <https://www.gardenfreshmarket.com/weekly-flyer>
- Target Terms of Use, affiliate datafeed terms, and partner portal references retained in `docs/research/retailer-target.md`; recheck at application.

### Repository files reviewed

- `AGENTS.md`
- `docs/research/retailer-comparison.md`
- `docs/research/retailer-marianos.md`
- `docs/research/retailer-garden-fresh.md`
- `docs/research/retailer-walmart.md`
- `docs/research/retailer-target.md`
- `docs/database-foundation.md`, `docs/database-architecture-review.md`
- `src/db/schema/reference.js`, `catalog.js`, `collections.js`, `generation.js`
- `drizzle/0000`–`0008` migrations
- `src/deals/dealGenerationService.js`, `fixtureDeals.js`, `dealCollection.js`, `dealPricing.js`, `ranking.js`
- `src/collections/collectionSnapshot.js`, `savedCollectionsService.js`
- `src/preferences/preferencesData.js`, `usePreferences.js`, `preferencesService.js`
- `src/App.jsx` and related page components
- `.env.example`, `package.json`, `source-audit/` (reference only)

### Evidence limits

- No partner account, API key, or contract was available; field lists, quotas, and partner terms for gated programs are based on official public documentation and earlier research.
- No vendor was contacted and no vendor data was tested.
- Public pages were observed as a shopper only. No scraping, bot bypass, or automated collection was performed.
- This document is a technical and business-readiness audit, not legal advice. Terms should be reviewed by the owner or counsel before signing or coding.

---

## 9. Recommended next steps

1. **Walmart:** Submit the affiliate application and ask the written permission questions in Section 6. Do not write an adapter until answers cover catalog storage, history, comparison, and price fields.
2. **Mariano's/Kroger:** Submit the partner request in parallel. Ask specifically about Mariano's coverage and Grocery Bunny's comparison and history use.
3. **Flipp:** Open a partner conversation only to learn whether Grocery Bunny can receive multi-merchant FlyerKit access and what rights come with it. Do not depend on it for V1.
4. **Hold** Target, Jewel-Osco, Garden Fresh, and all third-party vendors until a written permission path exists.
5. **Decide** the V1 store/ZIP model and category mapping. Approve location and source-rights schema changes as a separate future task.
6. **Build only after written approval.** The first adapter should be the single retailer whose written answer covers the most required fields.

**Final recommendation:** pursue **Walmart first as a gated pilot** and **Mariano's through Kroger partner access in parallel**. Expect a single-retailer V1, with an explicit store or ZIP. A multi-retailer, fully verified, no-approval pipeline is not available from the sources reviewed.

<!-- END -->
