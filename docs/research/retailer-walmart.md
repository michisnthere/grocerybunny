# Retailer Feasibility: Walmart

**Conclusion:** RECOMMENDED WITH LIMITATIONS  
**Limit:** Only as an approved Walmart affiliate, using the official Affiliate Marketing API with written approval for the proposed caching, refresh, and cross-retailer deal display. Do not scrape Walmart.com or use the API for price tracking/alerting.

**Research date:** 2026-12-31  
**Mode:** Read-only research. No scraper, adapter, application code, database schema, migration, dependency, configuration, or remote database was changed.

**Labels used in this report:**

- **Verified:** Observed directly on 2026-12-31 from the cited page or document.
- **Policy:** Stated in terms, API documentation, or official help text.
- **Unknown:** Not established by the evidence reviewed.
- **Assumption:** Needs owner or legal confirmation.

---

## 1. Summary

Walmart has a documented official API route: the Affiliate Marketing API on Walmart I/O. It returns item IDs, names, brands, images, UPCs, categories, descriptions, sale prices, MSRP, and price/availability by ZIP code or store. The API is free to approved affiliate developers and has a 5,000-call daily limit.

The restrictions are significant. Walmart's API terms say the API is available to affiliate partners **solely to advertise Walmart.com products online** and may not be used for other purposes without written permission. The affiliate terms prohibit price tracking and price alerting, require product price/availability updates within 24 hours, and prohibit redistribution of the datafeed. Walmart's website terms prohibit scraping and unauthorized automated agents. A public product page fetch from the research environment was blocked by a "Robot or human?" challenge.

**V1 fit:** The most practical official API path if Grocery Bunny becomes an approved affiliate and obtains written confirmation for its use case. Current terms do not clearly permit shared price history or cross-retailer comparison.

---

## 2. Available data sources

| Source | Access method | What it provides | Status |
| --- | --- | --- | --- |
| Affiliate Marketing API (Walmart I/O) | Approved affiliate account; consumer ID, RSA key, signed headers; Impact Radius publisher ID for affiliate links | Product lookup, search, catalog, taxonomy, reviews, stores, special-offer filters | **Verified** in Walmart I/O docs |
| Walmart Marketplace APIs | Approved marketplace sellers and solution providers | Seller item data, pricing/promotions for the seller's own listings | **Verified**; not a source of general Walmart retail prices |
| Walmart.com product pages | Public web pages | Name, brand, images, price, "was" price, unit price, size, category, fulfillment/stock context, Rollback badge, Walmart Cash offer entry points | **Verified** through browser-like readers; direct automated HTTP fetch was challenged |
| Walmart weekly flyer | Public page or Flipp | Weekly circular items, prices, sale dates | **Verified** as consumer content; not an API for Grocery Bunny |
| Walmart Cash / manufacturer offers | Walmart account; item page or app | Item-level cash-back offers with purchase requirements and expiration | **Verified** in Walmart help pages |
| Third-party data APIs | Various commercial providers | Walmart product and price data | **Verified** that providers exist; retailer authorization is mostly **Unknown** |

**API facts (verified in Walmart I/O docs):**

- Product lookup: price and availability in real time by item ID, UPC, or GTIN. Depends on `zipCode` and `storeId`; if both are absent, the default ZIP is San Bruno, California. `storeId` use requires additional approval from Walmart's business team.
- Search: up to 25 items per page; pagination stops at the top 1,000 items for a query.
- Catalog: paginated products filtered by category, brand, and special offers such as Rollback, Clearance, Special Buy, flash deals, extra savings, and annual events.
- Daily rate limit: 5,000 calls per day (Walmart I/O terms). Feed API access is restricted and must be requested.
- Product fields include `itemId`, `parentItemId`, `name`, `msrp`, `salePrice`, `priceInformation`, `upc`, `categoryPath`, `categoryNode`, brand, description, images, and product tracking URL.
- The API is designed for advertising and referral links. It does not appear to be a full grocery catalog feed with promotion conditions.

---

## 3. Product information

| Field | API | Public product page | Reliability notes |
| --- | --- | --- | --- |
| Product name | Yes (`name`) | Yes | Consistent |
| Brand | Yes (`brandName`) | Yes | Consistent |
| Product image | Yes (thumbnail, medium, large) | Yes | Walmart image CDN. Stability is **Unknown** over long periods; item IDs help. |
| Package size and unit | Usually embedded in the name; no separate structured size field in the affiliate docs reviewed | Yes, shown in title and unit price | Needs parsing. Variations and multi-packs complicate it. |
| Product category | Yes (`categoryPath`, `categoryNode`) | Yes | Walmart taxonomy; needs mapping. |
| Product URL | Yes (`productTrackingUrl` / product page URL) | Yes | Item ID is stable. Tracking URLs contain affiliate parameters and should not be used as catalog keys. |
| UPC / GTIN | Yes (`upc`) when available | Sometimes shown | Strong identifier, but not every item has one. |
| Regular price | `msrp` is present; a true "was" or regular price is not clearly documented as a dedicated API field | Yes ("Was $1.22") | **Partial/unverified.** MSRP is not the same as Walmart's regular price. Do not present MSRP as regular price without verification. |
| Promotional price | Yes (`salePrice`) | Yes ("Now $1.00") | Good for the current selling price. Does not by itself prove a discount. |
| "Was" / savings | Not clearly mapped in the reviewed API docs | Yes (`was $1.22`, "You save $0.22") | Need to test API responses with an approved key. |
| Unit price | Not a separate documented field | Yes (for example 8.3¢/fl oz) | Can be computed only when size is reliable. |
| Description | Yes (short/long) | Yes | Useful for matching. |
| Availability / fulfillment | Product lookup returns availability by ZIP/store; fulfillment varies | Pickup/delivery/shipping shown | Store/ZIP dependent. Does not guarantee local shelf stock. |

**Consistently available (API):** item ID, name, brand, images, UPC (where present), category, description, sale price, product URL.

**Optional or unreliable:** regular/"was" price mapping, package size as structured data, store-level regular price, promotion conditions, stock accuracy.

---

## 4. Promotion information

| Promotion feature | Evidence | Reliability |
| --- | --- | --- |
| Rollback / sale representation | Public pages show a "Rollback" badge with "Now $1.00, was $1.22." Catalog API can filter by `specialOffer` values including rollback, clearance, and specialBuy. | **Verified** for the selling price and badge. Regular price mapping in API is **Unverified**. |
| Start/end dates | Walmart product pages observed do not show a Rollback end date. Walmart Marketplace guidance says seller Rollbacks last 30-90 days and Reduced Price promos last 14-90 days, but that is marketplace seller guidance, not a guarantee for every Walmart.com Rollback. | **Unknown/Partial.** Do not invent end dates. |
| Membership-only prices | Walmart+ is mainly a delivery/shipping membership. Product pages say "Save with Walmart+" and "I want delivery savings with Walmart Plus," not a lower item price. | **Verified** as a benefit, not a simple item discount. |
| Coupons / cash-back offers | Walmart Cash manufacturer offers appear on eligible item pages. They require a Walmart account, a claim before purchase, and purchase before the offer's expiration. Paper coupons and Walmart Cash offers do not both apply to the same item in-store. | **Verified** in help pages. These are conditional cash-back offers, not instant price cuts. |
| Quantity / multi-buy | Marketplace sellers can run promo codes; Walmart retail pages may show multi-pack prices. A general Walmart.com multi-buy promo API was not found. | **Partial/Unknown.** Do not assume all multi-buy offers are exposed. |
| Marketplace seller promos | Seller promo codes have their own terms and often require a code at checkout. | **Verified** in Walmart help. |

**Can we reliably establish "currently on sale"?** Only when the source shows a current selling price and a comparable regular price, or a verified promotion badge linked to a known price change. `msrp` alone is not enough. "Rollback" is a strong signal, but without a regular price or end date, Grocery Bunny cannot reliably compute verified savings. Walmart Cash offers must be shown as conditional cash-back, not as a lower shelf price.

---

## 5. Geographic pricing

- **Price depends on location.** The Affiliate product lookup requires or defaults a ZIP code and can use a store ID. Without one, it defaults to San Bruno. Public pages shown during research used a pickup store or shipping ZIP (for example "Pickup from Sacramento Supercenter" and "Ships to Sacramento, 95829").
- **Prices vary by store.** Walmart states that prices can vary by store and market because of local costs, competition, inventory, and other factors. In-store and online prices can differ. Walmart's terms say pricing for Pickup and Delivery items matches the store that packs and delivers, but prices may vary between stores.
- **Store-level API access needs approval.** `storeId` lookup requires additional approval from Walmart's business team. ZIP-level lookup is available in the API docs.
- **Promotions can be local or online-only.** Rollbacks, clearance, marketplace offers, and Walmart Cash availability can vary by location. Walmart Cash manufacturer offers are only shown where legally allowed.
- **Implication for V1:** A Walmart price without a ZIP or store is not a verified local price. If V1 does not implement store selection, Grocery Bunny must pick and disclose a fixed ZIP/store context or label the price as online-only and location-dependent.

---

## 6. Reliability and freshness

| Topic | Finding |
| --- | --- |
| Update frequency | **Unknown as a retailer guarantee.** Walmart affiliate terms require the affiliate to update product information, including price and availability, within 24 hours of an update. That is a duty on the affiliate, not a promise that Walmart publishes every change within 24 hours. |
| Price consistency | Online, pickup/delivery, and in-store prices can differ. Marketplace sellers add another price source. |
| Product identifier stability | Walmart item ID is the strongest key. UPCs help matching but can be missing or duplicated across variants. |
| Image URL stability | CDN URLs exist. Long-term stability is **Unknown**. |
| Rate limits | Affiliate API: 5,000 calls/day. Search pagination stops at 1,000 results. Product lookup accepts up to 20 item IDs per call. |
| Access restrictions | Direct automated fetch of product pages returned a "Robot or human?" challenge. Website terms prohibit scraping and unauthorized agents. |
| Terms restrictions | API is for advertising Walmart.com products online. Affiliate terms prohibit price tracking/alerting and datafeed redistribution. |
| Shared catalog suitability | Technically good through the official API. Permitted only within affiliate/API terms or with written approval. |

**Freshness recommendation:** If approved, refresh shared Walmart prices at least every 24 hours to match the affiliate update requirement, and refresh before deal generation when cached data is older than 12 hours. Always include ZIP/store context and observation time. Mark data stale after 24 hours. Do not present stale prices as current. Store promotion end dates only when the source gives them.

---

## 7. Legal and operational feasibility

### Walmart website terms

**Policy — prohibited:**

- Using robots, spiders, automated devices, or unauthorized Agents to retrieve, index, scrape, data-mine, or gather Materials.
- Systematic downloading or storing of Materials.
- Using Materials to develop or train AI models.
- Commercial use or reproduction of product listings, descriptions, or prices without written consent.

**Policy — allowed:** Personal, non-commercial shopping use. Walmart has separate Agentic Access Terms for authorized shopping agents, but that is for shopping actions, not shared data collection. Grocery Bunny is not automatically an authorized Agent.

### Walmart I/O API terms and affiliate terms

**Policy — key limits:**

- API is for Walmart affiliate partners solely to advertise Walmart.com products online.
- API may not be used by Walmart competitors to analyze or review Walmart pricing or product availability.
- Affiliate websites may not include price tracking or price alerting.
- Affiliates must update product information, including price and availability, within 24 hours of an update.
- Affiliates may not redistribute, display, or syndicate the datafeed or product information to a third party partner, network, or agency.
- Affiliates may not scrape or spider the site.
- Affiliates may not use Walmart data for purposes outside the approved affiliate site.
- Walmart may revoke access at any time.

**Action needed:** Apply to the Walmart affiliate program and request API access. Get written answers on:

1. Whether Grocery Bunny's on-demand "Generate My Deals" output is acceptable affiliate advertising.
2. Whether a shared catalog with price history and periodic refresh counts as prohibited "price tracking."
3. Whether preserving price observations conflicts with the 24-hour update and no-redistribution rules.
4. Whether displaying Walmart prices next to other retailers is permitted.
5. Whether store-level (`storeId`) access is available for the target Illinois ZIP codes.

Until those answers are written, treat Walmart collection as conditional.

### Third-party APIs

Several vendors sell Walmart product and price data, including data-licensing and scraping-based APIs. Their retailer authorization is **Unknown**. Because Walmart's terms prohibit scraping and redistribution, buying data from a third party does not remove the compliance risk. Any provider must show written rights and indemnity terms. Legal review is required.

---

## 8. Technical implementation assessment

| Item | Assessment |
| --- | --- |
| Preferred collection method | Approved Walmart Affiliate Marketing API with signed requests; ZIP-level product lookup/search and catalog calls; affiliate links on product URLs. |
| Fallback method | None permitted for automated production collection. Do not scrape product pages or bypass the bot challenge. |
| Main technical challenges | Affiliate approval; RSA signature headers; 5,000/day limit; search top-1,000 cap; ZIP/store selection; no clear regular-price field; no promotion conditions/end dates; price tracking restriction; 24-hour update duty. |
| Expected maintenance burden | Medium-high. Affiliate compliance, signature/key rotation, rate-limit management, location handling, regular-price verification, and ongoing monitoring of terms. |
| Data normalization | Use Walmart item ID as source key; store UPC when present; parse size/unit from name with care; map `categoryPath`; keep sale price as observed; do not equate MSRP with regular price; store ZIP/store context; preserve cash-back offer text separately from price. |
| V1 suitability | Conditional. Best official API candidate for a first implementation if Walmart approves the use case. Not suitable without approval. |

---

## 9. Sample data verification

All samples were inspected on **2026-12-31**. Prices can change. A direct automated HTTP fetch of Walmart product pages was blocked by a bot challenge; the pages below were inspected through a browser-like reader after a search discovery.

| Sample type | Product / page | Observation | Source URL |
| --- | --- | --- | --- |
| Discounted product | Great Value Evaporated Milk, 12 fl oz, item `10534163` | "Rollback"; Now $1.00; was $1.22; 8.3¢/fl oz; "You save $0.22"; "Price when purchased online"; pickup from Sacramento Supercenter; no Rollback end date shown | https://www.walmart.com/ip/Great-Value-Evaporated-Milk-12-fl-oz-12-Servings/10534163 |
| Regular-priced product | Great Value Instant Nonfat Dry Milk, 25.6 oz bag, item `10415722` | $11.00; 43.0¢/oz; "Price when purchased online"; ships to Sacramento 95829; no promotion badge | https://www.walmart.com/ip/Great-Value-Instant-Nonfat-Dry-Milk-25-6-oz-Bag-Makes-8-Quarts-32-Servings-per-Container/10415722 |
| Promotion with conditions | Walmart Cash / manufacturer offers | Eligible items show the cash-back amount and purchase requirements. A Walmart account is required. Customer must claim the offer before purchase. Offers have expiration dates. Paper coupon and Walmart Cash offer cannot both apply to the same item in-store. | https://www.walmart.com/help/article/walmart-cash-faqs/3260c30df45443de80b4ac720717af28 |
| Incomplete information | Product pages via direct automated fetch | Direct HTTP fetch returned a "Robot or human?" page instead of product data. Search/read snapshots show price and product data, but they are not a reliable programmatic interface. | https://www.walmart.com/robots.txt |
| Product page with "was" price | Great Value Evaporated Milk | Page shows the "was" price and savings. The API documentation reviewed lists `salePrice` and `msrp`, not a clear regular-price field. Mapping must be tested with an approved API key. | https://walmart.io/docs/affiliates/introduction/item-response-groups |

**What this verifies:** Public pages expose clear Rollback and regular-price examples and conditional Walmart Cash offers. Direct automated access is blocked, and the official API has a limited field set.

**What this does not verify:** Regular-price mapping in the API, promotion end dates, API behavior for grocery categories and Illinois stores, or written permission for Grocery Bunny's shared catalog and comparison use.

---

## 10. Recommendation

**RECOMMENDED WITH LIMITATIONS.**

- **Preferred path:** Apply as a Walmart affiliate, obtain Affiliate API access, and get written approval for Grocery Bunny's caching, refresh, price-history, and cross-retailer display use.
- **Do not implement** scraping of Walmart.com or bypass the bot challenge.
- **Do not implement** price tracking or price alerts unless Walmart approves them in writing.
- **Use a ZIP or store context** for every price. Do not show a default San Bruno price to Illinois users.
- **Do not invent regular prices or promotion end dates.** If the API does not expose a reliable regular price, store the selling price and mark savings as unverified or unavailable.
- If Walmart does not approve the use case, do not collect Walmart data.

---

## 11. Sources

All sources accessed 2026-12-31.

- Walmart.com Terms of Use: https://help.walmart.com/app/answers/detail/a_id/8
- Walmart Affiliate Program terms: https://affiliates.walmart.com/terms
- Walmart I/O API terms of use: https://walmart.io/termsandcondition
- Walmart I/O Affiliate Marketing API introduction: https://walmart.io/docs/affiliates/v1/introduction
- Walmart I/O Product Lookup: https://walmart.io/docs/affiliates/v1/product-lookup
- Walmart I/O Search: https://walmart.io/docs/affiliates/v1/search
- Walmart I/O Catalog Product: https://walmart.io/docs/affiliates/v1/catalog-product
- Walmart I/O Item Response Groups: https://walmart.io/docs/affiliates/introduction/item-response-groups
- Walmart I/O APIs and Services: https://walmart.io/apirefservices
- Walmart Cash FAQs: https://www.walmart.com/help/article/walmart-cash-faqs/3260c30df45443de80b4ac720717af28
- Walmart Cash program terms: https://www.walmart.com/help/article/walmart-rewards-for-members-terms-of-use/a51d3371c4264f22ae008831dac08185
- Walmart Marketplace promotional pricing overview: https://marketplacelearn.walmart.com/guides/Growth%20opportunities/Promotions/Promotional-pricing:-Overview
- Walmart pricing FAQ: https://corporate.walmart.com/askwalmart
- Walmart affordability/pricing statement: https://corporate.walmart.com/about/everyday-affordability
- Walmart robot file: https://www.walmart.com/robots.txt
- Sample product pages:
  - https://www.walmart.com/ip/Great-Value-Evaporated-Milk-12-fl-oz-12-Servings/10534163
  - https://www.walmart.com/ip/Great-Value-Instant-Nonfat-Dry-Milk-25-6-oz-Bag-Makes-8-Quarts-32-Servings-per-Container/10415722
- Flipp weekly-ad examples (third-party consumer view): https://flipp.com/en-us/home-pa/weekly_ads/groceries
