# Retailer Data Feasibility Comparison — Grocery Bunny V1

**Research date:** 2026-12-31  
**Scope:** Read-only feasibility research for Mariano's, Garden Fresh Market, Walmart, and Target. No scraper, adapter, application code, database schema, migration, dependency, configuration, or remote database was changed.

**Labels:** **Verified** = observed directly on 2026-12-31; **Policy** = stated in terms or official documentation; **Unknown** = not established; **Assumption** = needs owner/legal confirmation.

---

## 1. Ranking by implementation feasibility

| Rank | Retailer | Report conclusion | Best available collection method | Main reason for rank |
| --- | --- | --- | --- | --- |
| 1 | Walmart | RECOMMENDED WITH LIMITATIONS | Official Affiliate Marketing API, if approved as an affiliate and if Walmart confirms the caching/comparison use in writing | Documented official API with product, price, UPC, image, and ZIP pricing; self-serve affiliate route is more accessible than a Kroger partner contract; still restricted by price-tracking and 24-hour update terms |
| 2 | Mariano's | RECOMMENDED WITH LIMITATIONS | Kroger Partner API contract; public API and website are prohibited | Best technical data (UPC, store price, promo price, promo dates via partner catalog, images, categories) but public API explicitly bans cross-retailer comparison and database creation; requires a partner contract |
| 3 | Target | NOT RECOMMENDED | Target partner API or approved affiliate Merchandiser Datafeed, if granted | No public API; partner-gated; terms prohibit scraping and commercial collection; price/promotions are not in static product HTML; store and Circle pricing are complex |
| 4 | Garden Fresh Market | NOT RECOMMENDED | Retailer-provided feed/API with written permission; manual entry is the only public fallback | No API; image-only weekly PDF; no UPC/SKU/product URL; mostly no regular price; stale flyer page; terms prohibit automation and deal aggregation |

**Recommended implementation order:** Walmart first, **only after approval**. Mariano's second, **only through a Kroger partner contract**. Target and Garden Fresh should stay out of the initial automated pipeline.

If neither Walmart nor Kroger grants written approval, do not implement automated retailer collection. In that case, a V1 pipeline with real, verified savings across these four retailers is not feasible under the approved requirements.

---

## 2. Why Walmart is first

Walmart is the only retailer with a documented self-serve-style affiliate API that covers product lookup, search, catalog, and ZIP-level price/availability. It has stable item IDs and UPCs, product names, brands, images, categories, and descriptions. That is enough to build a product catalog and identify current selling prices.

It is not a clean approval. Walmart's terms contain real conflicts with Grocery Bunny's requirements:

- The API is for advertising Walmart.com products online, not general data collection.
- Affiliate terms prohibit price tracking and price alerting.
- Affiliates must update price and availability within 24 hours.
- Affiliate terms prohibit datafeed redistribution.
- A reliable regular-price field is not clearly documented in the API; `msrp` is not the same as a regular price.
- Promotion conditions and end dates are not exposed in the reviewed API docs.

So Walmart is first **conditionally**, not unconditionally. The owner should get written answers before building an adapter.

**Why not Mariano's first despite better data?** Kroger's public API is the best technical fit, but its Acceptable Use page explicitly prohibits comparing prices with other retailers and gathering API data into a database. Grocery Bunny needs both. That moves Mariano's behind Walmart unless Kroger signs a partner agreement.

---

## 3. Best available collection method per retailer

| Retailer | Preferred method | Fallback | Collection status for V1 |
| --- | --- | --- | --- |
| Mariano's | Kroger Partner API (Catalog V2 / Product API Partner + Locations) under contract | None permitted for automation. Do not scrape the website or use the public API as a workaround. | Blocked until written Kroger partner approval. |
| Garden Fresh Market | Written retailer permission and a structured feed/API | Manual flyer entry with owner approval; not scalable | Not recommended. |
| Walmart | Approved Walmart Affiliate Marketing API (product lookup/search/catalog) with affiliate links | None permitted for automation. Do not scrape or bypass the bot challenge. | Blocked until affiliate approval and written use-case confirmation. |
| Target | Target partner API or approved affiliate Merchandiser Datafeed | None permitted for automation. Do not call internal Redsky endpoints or scrape. | Not recommended. |

**Third-party data providers:** Flipp's FlyerKit API is the clearest partner-style data option found. It carries circular data for all four retailers' weekly ads, including item name, brand, current/original price, SKU, validity dates, images, categories, and disclaimers. Access is not self-serve: tokens come from a Flipp account manager, and the API is for merchant/publisher applications. It covers weekly ads, not full store catalogs or all shelf prices. Other providers (RedCircle API, Bright Data, AZ Labs, ShopSavvy, data-scraping vendors) offer product/price datasets, but their authorization from the retailers is **Unknown**. Using a third-party scraper does not remove the retailer terms risk. Legal review is required before using any of them.

---

## 4. Required product and promotion fields: coverage matrix

Legend: **Yes** = verified available; **Partial** = available but incomplete or conditional; **No** = not found; **Dynamic** = on the public page only through client-side rendering or not exposed in static content.

| Requirement | Mariano's | Garden Fresh | Walmart | Target |
| --- | --- | --- | --- | --- |
| Product name | Yes (API/page) | Yes (flyer) | Yes (API/page) | Yes (page) |
| Brand | Yes | Partial (sometimes) | Yes | Yes |
| Product image | Yes (per-product) | No (flyer page image only) | Yes | Yes |
| Package size and unit | Yes, text; needs parsing | Partial (sometimes) | Partial (usually in name) | Yes (title/specs) |
| Product category | Yes (retailer taxonomy) | Partial (flyer sections only) | Yes | Yes |
| Product URL | Yes | No | Yes | Yes |
| UPC / GTIN | Yes | No | Yes (where present) | Yes (specs) |
| Regular price | Yes, store-level | Partial (rarely shown) | Partial (salePrice/MSRP; regular price mapping unverified) | Not in public static page |
| Promotional price | Yes, store-level | Yes (sale price) | Yes (`salePrice`) | Not in public static page |
| Sale start/end dates | Partial (weekly ad range; API date fields with sentinel values) | Yes, flyer-level only (weekly range) | Partial (badge/offer dates; API end date not documented) | Partial (help page: sale week; some offer dates) |
| Membership-only price | Partial (rewards/digital coupons) | Unknown/No | Mostly delivery membership, not item price; Walmart Cash requires account | Yes (Target Circle) |
| Coupon requirements | Partial (separate digital coupons; conditions not in API) | Unknown/No | Partial (Walmart Cash offers; account, claim, expiry, coupon conflict) | Partial (Circle/manufacturer coupon limits) |
| Quantity / multi-buy | Partial (pages show; partner API better) | Partial (flyer "2/$5" text) | Unknown/Partial (no general API found) | Yes (help page lists many) |
| Other conditions | Partial (SNAP, fulfillment, flavor variants) | Partial (store-only items, limits, typo disclaimer) | Partial (online price, location, pack size, Walmart Cash) | Partial (online-only, store-only, Circle limits, price-in-cart) |
| Reliable "currently on sale" proof | Only with store regular + promo + valid dates | Weak (usually no regular price) | Only with verified regular price + badge/sale price | Not through public pages |

### Key field findings

- **Regular price is the weak link for Walmart and Target.** Walmart shows a "was" price on public pages, but the API documentation lists `salePrice` and `msrp`. Target explicitly says its "Was" price is a 90-day median, not necessarily a regular price. Grocery Bunny must not present either as a verified regular price without checking the source meaning.
- **Promotion conditions are incomplete almost everywhere.** Mariano's has the best chance through Kroger Partner Catalog/Product APIs and digital coupons. Target's help page lists conditions, but not in a per-product feed. Garden Fresh flyer text is unstructured. Walmart Cash offers have conditions but are cash-back, not an instant price cut.
- **Garden Fresh cannot support product matching or price comparison reliably.** It lacks UPCs, stable IDs, per-product URLs, images, categories, and most regular prices.
- **Target product pages lack price in static HTML.** A programmatic extractor cannot rely on the public page HTML for price or promotions.

---

## 5. Geographic pricing limitations

| Retailer | Location needed for price | Price variation | Online vs in-store | Promotion scope | V1 implication |
| --- | --- | --- | --- | --- | --- |
| Mariano's | Yes. Public API requires `locationId`; website shows selected store. | Verified across stores and times. Some items show "Prices May Vary." | Website vs API can differ (Kroger FAQ). Exact online/in-store rule unknown. | Weekly ad tied to store/division; digital coupons/personalized offers vary by account/region. | Cannot show verified price without store selection. Use one labeled store per market or defer Mariano's. |
| Garden Fresh | Yes, one of two stores; online app asks for location. | Store-only items verified ("only at Mundelein"). ZIP pricing unknown. | Unknown. | Two-store flyer; some items restricted to one store. | Must label store. No ZIP pricing evidence. |
| Walmart | Yes. API defaults to San Bruno ZIP if none supplied; storeId needs approval. | Prices vary by store and market (Walmart statement). | Online/Pickup/Delivery/in-store can differ. | Rollbacks/clearance/local offers can vary. | Must use a defined ZIP/store for Illinois and label it. Never show the default San Bruno price. |
| Target | Yes. Store/shipping location used by site; help confirms variation. | Prices vary by store and online; in-store clearance not online; Circle offers can be personalized. | Online vs in-store can differ; price matching has exclusions. | Promotions may be online-only, in-store, or store-specific. | Cannot show verified local price without store context. Target Circle personalized deals must not be shown as universal. |

**Conclusion:** All four retailers require location context for trustworthy pricing. The requirement says V1 may not implement store selection. That does not make location optional for data correctness. V1 would need either (a) a clearly disclosed fixed store/ZIP per retailer, or (b) a store-selection design before price data is shown. Do not assume a national price.

---

## 6. Recommended initial freshness strategy

No retailer published a guarantee that its data updates on a specific schedule. Use source validity first, then a conservative TTL.

| Data type | Recommendation | Basis |
| --- | --- | --- |
| Store-level price/promotion from an authorized API | 12-24 hour TTL; refresh before generation when older than TTL; enforce 24-hour maximum for Walmart to align with affiliate terms | Walmart affiliate 24-hour update duty; Kroger API is live at request time; no published update guarantee |
| Weekly ad/flyer data | Use the ad validity window as a hard stop. Check for a new ad at each cycle boundary. Do not show after `valid_to`. | Mariano's and Garden Fresh ads are weekly; Target sale week is Sunday-Saturday ending 11:59pm PT; Garden Fresh flyer page was stale after its end date |
| Target (only if authorized) | Refresh at least daily; honor sale week and stated expiration times; keep Circle/member offers separate | Target help on sale periods and Circle expiration |
| Any stale or unverifiable data | Mark unavailable or stale; do not label savings as verified | Approved requirement: never present unreliable or incomplete pricing as verified savings |
| Location context | Store ZIP/store ID with every observation; refresh if the selected location changes | All four retailers vary price by location |
| Price history | Store observations only where the data license permits it. Walmart's price-tracking restriction and Kroger's database restriction must be resolved first. | Policy restrictions |

**Do not invent retailer update schedules.** Record `observed_at`, source, location, and source validity dates. Let the app decide freshness from those facts.

---

## 7. Legal and operational concerns

| Retailer | Main restriction | What is permitted | What is prohibited | Required action |
| --- | --- | --- | --- | --- |
| Mariano's / Kroger | Public API acceptable use and website terms | Displaying API product data as returned; using official partner APIs under contract | Cross-retailer comparison; systematic API data gathering to build a database; bots/scrapers on the website; commercial use of site content | Submit Kroger Partner Request; get written approval for shared catalog, price history, comparison, and display |
| Walmart | Affiliate API terms, affiliate program terms, website terms | Affiliate advertising of Walmart.com products through official API | Scraping; price tracking/alerting; datafeed redistribution; non-affiliate data analysis; unauthorized agents | Apply as affiliate; get written approval for caching, refresh, price history, and comparison |
| Target | Website terms and affiliate/partner terms | Approved partner API/datafeed use; personal noncommercial website use | Scraping; commercial collection; database building; unauthorized agents; API use without permission; price display without datafeed | Apply through Target partner/affiliate program; get written approval for datafeed, prices, promotions, and caching |
| Garden Fresh | Online terms and robot file | Browsing the public site as a consumer; written-permission use | Crawlers, robots, data mining, extraction, deal aggregation, scraping; robot file disallows PDFs | Ask Garden Fresh for written permission and a feed/API |
| Flipp / third parties | Partner-only FlyerKit; vendor terms | Flipp partner/publisher access with token | Self-serve signup; scraping Flipp; using vendor data without retailer rights | Contact Flipp; verify retailer authorization and indemnity for any third-party vendor |

**Items that need legal or business review:**

1. Whether a shared catalog with price history is allowed under each data agreement.
2. Whether cross-retailer price comparison is allowed under each agreement.
3. Whether generated deal collections may include saved price/promotion snapshots.
4. Whether product images may be hot-linked, cached, or stored.
5. How to display retailer disclaimers, attribution, and "prices may vary" notices.
6. Whether a third-party data vendor has actual retailer authorization.
7. Whether affiliate disclosure and link rules apply to generated collections and PDF/PNG exports.

**Do not bypass** CAPTCHA, bot challenges, authentication, rate limits, or other access controls. The Walmart product-page bot challenge and Mariano's dynamic page failures are not obstacles to work around; they are signals to use official channels.

---

## 8. Biggest technical blockers

1. **No source for all four retailers permits the required shared catalog, price history, and cross-retailer comparison without written permission.** This is a legal blocker before it is a technical one.
2. **Location-dependent pricing on all four retailers.** Every retailer needs a store or ZIP context for a trustworthy price; V1 store selection is undecided.
3. **Regular-price reliability.** Walmart API does not clearly expose a regular price, and Target's "Was" is a 90-day median. Grocery Bunny cannot verify savings without a comparable regular price.
4. **Promotion conditions and end dates.** API/feed coverage is partial. Mariano's quantity offers and digital coupons, Walmart Cash offers, Target Circle/Buy N Get M, and Garden Fresh flyer limits all need separate modeling and source text.
5. **Garden Fresh data quality.** Image-only PDF, no UPC/SKU/product URL, missing regular prices, no per-item images, store-only items, stale flyer page.
6. **Target access.** No public API; price/promotions are not in static HTML; partner portal is gated.
7. **Price-history requirement.** Walmart prohibits price tracking/alerting in affiliate terms; Kroger prohibits database building in public API terms. Price history must be negotiated in writing.
8. **Concurrent collection and one-retailer failure isolation** are not hard technically, but they cannot be tested against real sources until authorized access exists.

---

## 9. Is a complete V1 generation pipeline feasible?

**No, not with the sources that are currently accessible.**

The approved requirements need:

- Only current sales as deals.
- Regular and promotional prices to calculate savings.
- Promotion conditions and expiration dates preserved.
- Shared retailer data reused and refreshed when stale.
- A single failure isolated to one retailer.
- Never inventing prices, promotions, or expiration dates.
- Never presenting unreliable pricing as verified savings.

Across the four retailers, no currently accessible source satisfies all of these together:

- Mariano's has the data but explicitly prohibits comparison and database use through public access.
- Walmart has an official API but restricts affiliate use, price tracking, and datafeed reuse, and lacks clear regular-price/conditions coverage.
- Target has no public API, and public pages lack price/promotions.
- Garden Fresh has only an image flyer with incomplete fields and terms that prohibit automated aggregation.

**What is feasible after approval:**

- A single-retailer deal generation pipeline is technically feasible with an approved Walmart Affiliate API or Kroger Partner API. It would still need store/ZIP context, conservative freshness rules, and honest handling of missing conditions or regular prices.
- A multi-retailer **fully verified** savings comparison is not feasible until at least two retailers provide written data rights and reliable regular/promotional price data.
- A weekly-ad-only comparison using Flipp partner data could be explored as a later path, but it would be limited to advertised sale items, would miss shelf-price catalog coverage, and would still need partner access and legal review.

**Recommended V1 path:**

1. Do not build scrapers or production collection code.
2. Start business/legal approval with **Walmart** (affiliate API) and **Mariano's/Kroger** (partner API) in parallel. Walmart is first because its affiliate API is the most accessible official route.
3. Ask both retailers in writing for permission covering shared catalog storage, price history, store/ZIP scope, cross-retailer comparison, generated collections, and image use.
4. If approval is granted, implement one retailer first with a small, reviewed, cached adapter and explicit freshness/metadata rules.
5. Keep Target and Garden Fresh out of V1 unless they provide written data agreements. Revisit Flipp FlyerKit as a possible weekly-ad data partner for retailers that do not provide APIs.
6. Do not call the pipeline "complete" until at least the supported retailers have reliable regular price, promotional price, conditions, and expiration data.

---

## 10. Open questions for the owner and legal review

1. Does V1 allow a fixed store or ZIP per retailer if full store selection is deferred?
2. Is a single-retailer V1 acceptable if multi-retailer approvals are not ready?
3. May saved collections keep price/promotion snapshots, and for how long?
4. Will Grocery Bunny apply to retailer affiliate/partner programs, and who owns those business relationships?
5. Is there budget for a licensed third-party data provider, and who verifies its retailer authorization?
6. Are product images linked, cached, or stored? Each option has different terms.
7. What disclaimer and attribution text is required for each retailer?
8. Should Garden Fresh be excluded or manually curated with permission?

---

## 11. Sources

All sources accessed 2026-12-31. Detailed citations are in each retailer report.

- Mariano's report: `docs/research/retailer-marianos.md`
- Garden Fresh report: `docs/research/retailer-garden-fresh.md`
- Walmart report: `docs/research/retailer-walmart.md`
- Target report: `docs/research/retailer-target.md`
- Kroger acceptable use: https://developer.kroger.com/documentation/public/getting-started/acceptable-use
- Kroger partner documentation: https://developer.kroger.com/documentation/partner
- Walmart I/O terms: https://walmart.io/termsandcondition
- Walmart affiliate terms: https://affiliates.walmart.com/terms
- Walmart.com terms: https://help.walmart.com/app/answers/detail/a_id/8
- Target terms: https://www.target.com/c/terms-conditions/-/N-4sr7l
- Target partner terms: https://partners.target.com/termsandconditions
- Garden Fresh terms: https://shop.gardenfreshmarket.com/terms-and-conditions
- Garden Fresh robot file: https://www.gardenfreshmarket.com/robots.txt
- Flipp FlyerKit API docs: https://api.flipp.com/flyerkit/v3.0/documentation
- Flipp coverage examples:
  - https://flipp.com/en-us/cicero-il/weekly_ad/8251989-marianos-weekly-ad
  - https://flipp.com/en-us/mundelein-il/stores/garden-fresh-market
  - https://flipp.com/en-us/maryville-tn/weekly_ad/8238314-target-weekly-circular
  - https://flipp.com/en-us/home-pa/weekly_ads/groceries
