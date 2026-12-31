# Retailer Feasibility: Mariano's

**Conclusion:** RECOMMENDED WITH LIMITATIONS  
**Limit:** Only through an approved Kroger Partner API contract or written Kroger consent. The self-service public API and the Mariano's website are not permitted for this use case.

**Research date:** 2026-12-31  
**Mode:** Read-only research. No scraper, adapter, application code, database schema, migration, dependency, configuration, or remote database was changed.

**Labels used in this report:**

- **Verified:** Observed directly on 2026-12-31 from the cited page or document.
- **Policy:** Stated in terms, API documentation, or official help text.
- **Unknown:** Not established by the evidence reviewed.
- **Assumption:** Needs owner or legal confirmation.

---

## 1. Summary

Mariano's has the strongest technical data of the four retailers. Its parent company, Kroger, publishes a free self-service Products API with UPCs, brands, sizes, images, regular and promotional prices, store-level pricing, fulfillment flags, and aisle data. Kroger also has Partner APIs with catalog data, promotion dates, and multi-buy fields.

The public API cannot be used for Grocery Bunny as written. Kroger's Acceptable Use page explicitly prohibits "comparing products/prices among other retailers" and "systematically scraping or gathering response data to create a database." The Mariano's website terms also prohibit automated collection. A Kroger Partner contract or written consent is required before collection.

**V1 fit:** Good technical fit after written approval; not usable through self-service access.

---

## 2. Available data sources

| Source | Access method | What it provides | Status |
| --- | --- | --- | --- |
| Kroger Public Products API | OAuth2 client credentials; free developer account | Product search/details, UPC, brand, description, categories, images, size, price at a location, promo price, fulfillment, aisle, stock level | **Verified** in documentation; **Policy** forbids the proposed use |
| Kroger Public Locations API | OAuth2 client credentials | Store location IDs by ZIP or latitude/longitude; default radius 10 miles | **Verified** in documentation |
| Kroger Partner API (Products, Catalog V2, Locations) | Contract with Kroger; partner request form | Catalog search by UPC/location, promo dates, multi-buy fields, inventory, deleted items | **Verified** in documentation; access requires a contract |
| Mariano's public product pages | Public web pages, dynamic store context | Name, brand context, UPC, size, regular/sale price, unit price, savings text, aisle, fulfillment, SNAP flag, images, description, nutrition, ingredients | **Verified** on 2026-12-31 |
| Mariano's weekly ad | Dynamic web page; store selection or `DivisionId`/`StoreCode` parameters | Weekly sale items and ad date range | **Verified**, but page was stale or failed during research |
| Mariano's digital coupons | Web page; account/clipping flow for redemption | Digital coupon offers and terms | **Verified**; page returned "no coupons" during research |
| Third-party weekly-ad copies (for example Flipp, Weekly Ads HQ) | Consumer sites or partner APIs | Sale items, sale dates, prices | **Verified** as third-party copies, not official Grocery Bunny sources |

**Public API facts (verified):**

- Products API limit: 10,000 calls per day. Locations API limit: 1,600 calls per day per endpoint. Access tokens last 30 minutes.
- Price requires `filter.locationId`. Without a location, product search returns no price.
- Product API returns `price.regular` and `price.promo`, plus `nationalPrice` when available. A public API example shows `expirationDate` with a `9999-12-31` sentinel value, which must not be treated as a real expiration date.
- The public Products API does not expose full multi-buy, digital-coupon, or membership conditions. Partner Catalog/Product APIs expose more promotion fields such as `nfor`, `effectiveDate`, and `expiredDate`, but the exact contract terms are unknown.
- Public API results may differ from the Mariano's website. Kroger's FAQ states this directly.

---

## 3. Product information

| Field | Public API | Public product page | Reliability notes |
| --- | --- | --- | --- |
| Product name | Yes (`description`) | Yes | Consistent |
| Brand | Yes (`brand`) | Shown in title/brand context | Mostly consistent; some items are generic or store-brand |
| Product image | Yes (multiple sizes, front/back) | Yes | Kroger image URLs use UPC and perspective. Stability depends on Kroger's CDN and images may be missing for some items. |
| Package size and unit | Yes (`items[].size` as text) | Yes (for example "18 ct / 0.5 oz") | Text is not normalized. Some items are sold by weight or count. |
| Product category | Yes (`categories[]`) | Breadcrumb/category context | Retailer taxonomy. Needs mapping to Grocery Bunny categories. |
| Product URL | Yes (`productPageURI`) | Yes | Stable pattern: `/p/<slug>/<UPC>`. Slug can change; UPC is the stronger key. |
| UPC / GTIN | Yes (`productId`, `upc`) | Yes | Strong, stable identifier when present. |
| Regular price | Yes, with store location | Yes | Store-specific. Some items show "Prices May Vary" instead of a price. |
| Promotional price | Yes (`promo`), with store location | Yes ("Sale: $X discounted from $Y") | Not every sale is a simple price cut. Quantity conditions may apply. |
| Unit price | API has unit-price estimates | Yes | Retailer unit price can be wrong. Research saw "$3.99/oz" on hamburger buns and "$3.99/each" on bread. Do not trust it without validation. |
| Description, nutrition, ingredients | Description yes; nutrition not supported by public API | Yes | Useful for matching but not required for V1. |

**Consistently available:** UPC, name, brand, image, size text, category, product URL, store-level regular price, store-level promo price.

**Optional or unreliable:** unit price, national price, stock level, "Prices May Vary" items, promo conditions, promo end dates, package-size normalization.

---

## 4. Promotion information

| Promotion feature | Evidence | Reliability |
| --- | --- | --- |
| Sale price vs regular price | Product page shows "Sale: $2.67 discounted from $2.99" and similar text. Public API returns `regular` and `promo`. | **Verified**. Good when both values are present. |
| Promotion start/end dates | Weekly ad page shows a date range. Public API schema includes expiration/effective date fields, but examples include a `9999-12-31` sentinel. | **Partial**. Do not trust dates without checking the specific offer. |
| Membership-only prices | Mariano's promotes a free rewards membership and personalized digital coupons. Weekly ad savings are described as automatically applied at checkout in store and online. | **Partial**. The public API does not clearly label membership requirements. |
| Digital coupons | Mariano's has a Digital Coupons page. Coupons are clipped to a Shopper's Card and have offer-specific limits. Kroger's coupon policy says one store/manufacturer coupon per item, three redemptions per day per household unless noted, and no third-party promo codes unless authorized. | **Verified** as a separate offer type. The public Products API does not expose these conditions. |
| Quantity / multi-buy | Product pages show "3 For $8.00" and "Save $1 each when you buy 5 or more." The public API schema mainly shows one promo price; partner Catalog V2 shows `nfor` fields. | **Partial**. Public API is not enough; partner access is better. |
| Other conditions | Product pages can show "SNAP EBT Eligible," "Pickup Available," and restrictions such as flavor options. Fine-print conditions are not shown on every product page. | **Partial**. |

**Can we reliably establish "currently on sale"?** Only when the source gives both a regular price and a promo price for a selected store, and the offer is within its validity window. Quantity offers need their conditions preserved. Digital coupons need separate handling. Without a store location, the public API returns no price.

---

## 5. Geographic pricing

- **Store selection is required for price.** The public Products API needs `filter.locationId` to return prices. The Mariano's website shows a "Pickup at Marianos ..." store in the header and prices for that store.
- **Prices vary by store.** Research saw the same UPC at different prices across store contexts:
  - Alani Nu Cherry Slush, UPC `0081003051225`: $2.67 sale from $2.99 at Bronzeville in one read; a search snapshot showed $2.25 sale from $2.99 with "4 For $9.00" at another store.
  - KIND Chocolate Chip Chewy Granola Bars, UPC `0060265226085`: $6.99 at Crystal Lake in one read; a search snapshot showed $6.49 sale from $6.99 with a "buy 5 or more" offer at Shorewood.
  - Simple Truth Organic Fruit Strip Variety Pack, UPC `0001111013987`: $8.99 at Crystal Lake in one read; a search snapshot showed $7.99 sale from $8.99 at another store.
  These are observations, not proof of a rule. They show that location and time affect price.
- **Some items have no fixed price.** The Classico Cabernet Marinara page showed "Prices May Vary" with no price.
- **Online vs in-store:** The website presents pickup/delivery and store pricing. Kroger's FAQ notes that website results can differ from API results. The exact online-versus-in-store price rule is **Unknown** for Mariano's.
- **National/regional/store promotions:** Weekly ads are tied to a store or division. Digital coupon availability and personalized offers can vary by account. Kroger's own guide says digital coupons can vary by region. Assume promotions are not fully national.
- **Implication for V1:** Without store selection, Grocery Bunny cannot show a verified Mariano's price or savings. If V1 does not implement store selection, Mariano's cannot supply reliable price data unless Grocery Bunny chooses one fixed store per market and labels it clearly.

---

## 6. Reliability and freshness

| Topic | Finding |
| --- | --- |
| Update frequency | **Unknown as a guarantee.** Weekly ads appear to follow a Wednesday-to-Tuesday cycle. Observed ad labels included "December 9 - 15"; third-party ad copies for the research date listed "Dec 30 - Jan 5." |
| Page consistency | **Verified instability.** On 2026-12-31, the Mariano's weekly ad page showed "December 9 - 15," then "We're having trouble getting your Weekly Ad," or loaded no deals. A store-specific weekly ad URL still showed "December 9 - 15." Direct HTTP requests to Mariano's timed out or failed; browser-like readers got pages. |
| Price consistency | Store and time variation was observed. Some pages show "Prices May Vary." |
| Product identifier stability | UPC is stable and appears in the URL. Product slugs can change. |
| Image URL stability | Kroger image URLs are UPC-based and likely stable while the item exists. CDN changes are possible. This is an **Assumption**, not a guarantee. |
| Rate limits | Public Products API: 10,000/day. Locations API: 1,600/day per endpoint. Partner API limits are set by contract. Website rate limits are not published. |
| Terms restrictions | Public API use is explicitly prohibited for cross-retailer comparison and database creation. Website terms prohibit bots, crawlers, scrapers, and data-mining tools. |
| Shared catalog suitability | Technically suitable through a partner API. Not permitted through public access. |

**Freshness recommendation:** If Kroger grants partner access, use source validity dates first. If an offer has no reliable end date, refresh store-level prices at least every 12-24 hours and before "Generate My Deals" when the cached data is older than the TTL. Mark data stale after the TTL. Never show a Mariano's sale as current after the weekly ad period ends. Do not create a universal guarantee about Kroger's update schedule.

---

## 7. Legal and operational feasibility

### Kroger public API

**Policy — prohibited:**

- Comparing products/prices among other retailers.
- Systematically scraping or gathering response data to create a database.
- Manipulating product data, including changing name, description, or price.
- Caching copies longer than permitted by cache headers; building databases or permanent copies from API content.
- Using the API for competitive or comparative analysis under the developer terms.

**Policy — acceptable:**

- Displaying product data exactly as returned.
- Omitting or filtering irrelevant fields.
- Using a Kroger Developer account and OAuth client credentials.

The "acceptable" rules do not override the explicit bans on cross-retailer comparison and database creation. Grocery Bunny needs both a shared catalog and cross-retailer comparison, so the public API is not appropriate.

### Mariano's website

**Policy — prohibited:** Using bots, crawlers, scrapers, or data-mining tools to access, collect, extract, or monitor information from Kroger Sites; circumventing access restrictions; using content for commercial purposes without permission. The license is personal, non-commercial use only. The 2026 robot file says retrieval agents are welcome except listed paths and training-only crawlers, but the website terms still prohibit automated collection. The robot file does not grant permission.

### Kroger Partner API

**Policy:** Access requires a contractual agreement. Partner APIs are not self-service. Kroger says access is limited to specific use cases. Product API (Partner), Catalog API V2, and Location API (Partner) exist. Kroger's developer FAQ says to submit a Partner Request.

**Action needed:** Submit a partner request and get written confirmation that Grocery Bunny may:

1. Store a shared Mariano's catalog and price/promotion history.
2. Compare Mariano's prices with other retailers.
3. Display product data in generated deal collections.
4. Cache data for the proposed freshness window.

Also confirm brand/attribution requirements and whether Mariano's is included in the partner location/catalog coverage. Partner Location API lists Kroger banners, but Mariano's is not in that snippet's subsidiary list. Kroger's public site says Mariano's is part of Kroger; coverage must be confirmed in writing.

---

## 8. Technical implementation assessment

| Item | Assessment |
| --- | --- |
| Preferred collection method | Kroger Partner API (Catalog V2 / Product API Partner + Locations) under a signed contract. |
| Fallback method | None that is permitted for automated collection. Manual review is not viable for a shared catalog. Do not scrape the website or use the public API as a workaround. |
| Main technical challenges | Store/ZIP selection for price; partial promotion conditions; promo expiration sentinel values; unit-price errors; regional offers; availability not equal to stock; partner coverage for Mariano's must be confirmed. |
| Expected maintenance burden | Medium. OAuth token management, rate limits, location mapping, catalog/price normalization, offer-deduplication rules, and periodic contract/compliance review. |
| Data normalization | Normalize UPC to GTIN; parse size text into quantity and unit; map Kroger categories; keep source wording for conditions; do not trust retailer unit price without a reliable size; treat `9999-12-31` as "no reliable end date"; preserve store/location ID with every price. |
| V1 suitability | Technically strong, but **only after written approval**. Not suitable through public access. |

---

## 9. Sample data verification

All samples were inspected on **2026-12-31**. Store location is shown where the page displayed it. Prices can change.

| Sample type | Product / page | Observation | Source URL |
| --- | --- | --- | --- |
| Discounted product with quantity condition | Alani Nu Cherry Slush Sugar Free Energy Drink, 12 fl oz, UPC `0081003051225` | $2.67 sale from $2.99; $0.22/fl oz; "Savings: Sale — 3 For $8.00"; Pickup Available; SNAP EBT Eligible; store: Bronzeville | https://www.marianos.com/p/alani-nu-cherry-slush-sugar-free-energy-drink-can/0081003051225 |
| Regular-priced product | Simple Truth Organic Fruit Strip Variety Pack, 18 ct / 0.5 oz, UPC `0001111013987` | $8.99 (no sale shown in this read); aisle 17; store: Crystal Lake. A different store snapshot showed $7.99 sale from $8.99. | https://www.marianos.com/p/simple-truth-organic-fruit-strip-variety-pack/0001111013987 |
| Sale with quantity condition, location difference | KIND Chocolate Chip Chewy Granola Bars, 10 ct, UPC `0060265226085` | Crystal Lake read: $6.99, no sale shown. Earlier or other-store snapshot: $6.49 sale from $6.99; "Save $1 each when you buy 5 or more"; aisle 13/17. | https://www.marianos.com/p/kind-chocolate-chip-chewy-granola-bars/0060265226085 |
| Incomplete/missing price | Classico Cabernet Marinara with Herbs Pasta Sauce, 24 oz, UPC `0004112927445` | Page shows "Prices May Vary" with no price; aisle and SNAP flag shown; store: Shorewood. | https://www.marianos.com/p/classico-cabernet-marinara-with-herbs-pasta-sauce/0004112927445 |
| Weekly ad behavior | Mariano's Weekly Ad | Page showed "December 9 - 15" or failed to load on 2026-12-31; store-specific URL also showed "December 9 - 15." | https://www.marianos.com/weeklyad |
| Digital coupons | Mariano's Digital Coupons | Page returned "We're not finding any coupons right now, please try again later." | https://www.marianos.com/savings/cl/coupons/ |

**What this verifies:** Product pages expose rich fields, regular and sale prices, quantity conditions, and store-specific context. They also show stale content, "Prices May Vary" items, and price differences across stores.

**What this does not verify:** A signed Kroger partner agreement, full promotion condition coverage, exact update times, image URL stability over time, or online-versus-in-store price rules.

---

## 10. Recommendation

**RECOMMENDED WITH LIMITATIONS.**

- **Preferred path:** Apply for a Kroger Partner API contract and get written approval for shared catalog storage, price/promotion history, cross-retailer comparison, and display in generated collections.
- **Do not implement** collection through the public Products API or the Mariano's website. Both are prohibited for this use case.
- **Do not assume** V1 can show Mariano's prices without store/ZIP selection. The public API requires a location, and prices vary by store.
- **Treat promotion conditions as required data.** A promo price alone is not enough for quantity offers or digital coupons.
- If Kroger does not grant partner access, Grocery Bunny should not collect Mariano's data and should treat Mariano's as unavailable in V1.

---

## 11. Sources

All sources accessed 2026-12-31.

- Kroger acceptable use of public APIs: https://developer.kroger.com/documentation/public/getting-started/acceptable-use
- Kroger developer terms of service: https://developer.kroger.com/terms
- Kroger API FAQ (rate limits, prices, partner access): https://developer.kroger.com/support/faq
- Kroger Products API overview: https://developer.kroger.com/documentation/api-products/public/products/overview
- Kroger Products API reference: https://developer.kroger.com/reference/api/product-api-public
- Kroger Catalog API V2: https://developer.kroger.com/api-products/api/catalog-api-v2
- Kroger partner API documentation: https://developer.kroger.com/documentation/partner
- Mariano's website and app terms: https://www.marianos.com/i/terms/website-and-app
- Mariano's weekly ad: https://www.marianos.com/weeklyad
- Mariano's digital coupons info: https://www.marianos.com/savingsoverview/coupons-info
- Kroger coupon policy: https://www.kroger.com/i/terms/coupon-policy
- Mariano's robot file: https://www.marianos.com/robots.txt
- Sample product pages:
  - https://www.marianos.com/p/alani-nu-cherry-slush-sugar-free-energy-drink-can/0081003051225
  - https://www.marianos.com/p/kind-chocolate-chip-chewy-granola-bars/0060265226085
  - https://www.marianos.com/p/simple-truth-organic-fruit-strip-variety-pack/0001111013987
  - https://www.marianos.com/p/classico-cabernet-marinara-with-herbs-pasta-sauce/0004112927445
- Third-party weekly-ad snapshots (used only to compare dates): https://weeklyadshq.com/stores/marianos and https://easyweeklyads.com/marianos-weekly-ad/
