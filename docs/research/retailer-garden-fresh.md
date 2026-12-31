# Retailer Feasibility: Garden Fresh Market

**Conclusion:** NOT RECOMMENDED

**Research date:** 2026-12-31  
**Mode:** Read-only research. No scraper, adapter, application code, database schema, migration, dependency, configuration, or remote database was changed.

**Labels used in this report:**

- **Verified:** Observed directly on 2026-12-31 from the cited page or document.
- **Policy:** Stated in terms, API documentation, or official help text.
- **Unknown:** Not established by the evidence reviewed.
- **Assumption:** Needs owner or legal confirmation.

---

## 1. Summary

Garden Fresh Market has two Illinois stores (Buffalo Grove and Mundelein). It publishes a weekly flyer as a four-page image-only PDF on its Squarespace website and operates an online ordering site powered by Homesome. The online site requires a store/location choice and its product data is rendered in the browser; no public API was found.

The flyer shows sale prices, some units, some brands, occasional regular prices, and the weekly sale date range. It does not show UPCs or SKUs, product URLs, reliable package sizes for every item, or regular prices for most items. The current flyer at research time was dated December 23-29, 2026, and was still posted on December 31 after its sale dates had ended. The website terms prohibit crawlers, robots, data-mining or extraction tools, and aggregating deals or content. The main site robot file also disallows PDFs.

**V1 fit:** Not suitable for automated collection. Manual weekly entry might be considered only with owner approval and would still lack regular prices and stable product identifiers.

---

## 2. Available data sources

| Source | Access method | What it provides | Status |
| --- | --- | --- | --- |
| Garden Fresh weekly flyer page | Public web page | Link to the current PDF and sale date range | **Verified** on 2026-12-31 |
| Weekly flyer PDF | Public PDF link on the site; hosted on Squarespace static storage | Four image-only pages, sale items, sale prices, units, some regular prices and store restrictions | **Verified** on 2026-12-31 |
| Garden Fresh online ordering site | Browser app powered by Homesome; select Buffalo Grove or Mundelein | Product browsing, cart, pickup/delivery ordering | **Verified** as a site; product API and field list **Unknown** |
| Older/alternate online storefront | Links to `shop.gardenfreshonline.com/buffalogrove#/` and `/mundelein#/` | Location-specific online ordering | **Verified** links exist; not inspected for product extraction |
| Instacart storefront | Third-party marketplace | Product listings, prices, stock for Garden Fresh Market | **Verified** page exists; not an official Garden Fresh source, and prices may differ |
| Flipp weekly ad | Third-party consumer/partner platform | Garden Fresh weekly ad data | **Verified** page exists for Mundelein |
| Direct API | None found | — | **Unknown/None found** |

**Site facts (verified):**

- The main website is a Squarespace site. Its robot file disallows `/api/`, search, some query formats, and `/*.pdf$` for all crawlers. The weekly flyer page links a PDF anyway. A production crawler following the robot file would not fetch that PDF.
- The online ordering subdomain returned the same JavaScript app shell for `/products` and for `/robots.txt`; no separate robot policy was served there. The app shows a location selector (Buffalo Grove or Mundelein). No product data appeared in the raw HTML.
- The FAQ says users can browse products without an account, but an account is required to order. It describes pickup and delivery.
- A separate page lists two locations and links `shop.gardenfreshonline.com` storefronts. The exact relationship between `shop.gardenfreshmarket.com` and `shop.gardenfreshonline.com` is **Unknown**; confirm with the retailer.
- The flyer is 4 pages and about 3.4 MB. Each page contains one large JPEG image, not text. Text extraction returned zero characters on all four pages.

---

## 3. Product information

| Field | Flyer PDF | Online ordering site | Reliability notes |
| --- | --- | --- | --- |
| Product name | Yes | Likely in browser app; not verified | Flyer names are display text, sometimes with brand and size mixed. |
| Brand | Sometimes (for example Boar's Head, Nestlé, La Preferida) | Not verified | Many items have no brand. |
| Product image | Flyer photos only; image URL is the full page JPEG | Not verified | No per-product image URLs. Page image is not suitable as a product image. |
| Package size and unit | Sometimes (for example 12 oz, 16 oz, 10 oz, 4 lb, 1 kg); some items are per lb or each | Not verified | Inconsistent. Some names lack a size or unit. |
| Product category | Only flyer section headers (Grocery, Seafood, Meat, Deli, Dairy, Frozen, Produce, Beverages & Liquor) | Not verified | No per-item category hierarchy. |
| Product URL | None | Product pages may exist in browser app | No product link on the flyer. |
| UPC / SKU / GTIN | None | Not verified | No stable product identifier on the flyer. |
| Regular price | Occasionally (for example chicken breast "Regular... $2.49 Lb.") | Not verified | Missing for most sale items. |
| Promotional price | Yes | Not verified | Sale price is the main price shown. Multi-buy formats such as "2/$5" appear. |
| Unit price | Not calculated on flyer | Not verified | Units are printed but not standardized. |
| Description | No | Not verified | Flyer has no product descriptions. |

**Consistently available (flyer):** product name, sale price, sale date range, flyer page/section.

**Optional or unreliable:** brand, package size, unit, regular price, product image, category, product identifier, product URL. Most of the fields required for Grocery Bunny's matching and price comparison are missing or inconsistent.

---

## 4. Promotion information

| Promotion feature | Evidence | Reliability |
| --- | --- | --- |
| Sale price vs regular price | Flyer shows sale prices. One example shows "Regular... $2.49 Lb." next to the $1.99/lb chicken breast sale price. Most items show no regular price. | **Partial**. Savings cannot be verified for most items. |
| Sale dates | Flyer page 1 says "Wednesday, December 23rd, 2026 Thru Tuesday, December 29th, 2026." The weekly flyer page said "SALES DATES: 12/23/26-12/29/26." | **Verified** for the flyer. It was already expired on the research date. |
| Membership-only prices | No membership/loyalty price design was seen on the flyer. | **Unknown** |
| Coupons | No coupon codes or clip requirements seen on this flyer. | **Unknown** |
| Quantity / multi-buy | Flyer shows "2/$5" for pineapple, "2/$3" for D'Gari gelatin, and "2/$5" for La Lechera Original. No store-wide multi-buy terms are shown beyond the price text. | **Verified** as flyer text; limits are not clear. |
| Store restrictions | Page 1 says "AVAILABLE ONLY AT MUNDELEIN LOCATION" for Barbacoa and Tamales. Footer says "Certain items not available at all stores" and "We reserve the right to limit quantities." | **Verified** |
| Disclaimers | Footer says: "Not responsible for typographical or printing errors. We reserve the right to limit quantities. Certain items not available at all stores." | **Verified** |
| "Amor Sale!" / "Beer Sale!" | Flyer uses section labels such as "Amor Sale!" and "Beer Sale!" for groups of items. | **Verified**; these are labels, not structured promotion rules. |

**Can we reliably establish "currently on sale"?** Only that a product appears in the current flyer with a sale price for the flyer date range. We cannot verify the true regular price for most items, cannot match the item to a SKU, and cannot tell whether the item is in stock. A flyer item also may be store-specific. After the flyer end date, it must not be shown as current.

---

## 5. Geographic pricing

- **Two stores only:** Buffalo Grove (770 S. Buffalo Grove Rd.) and Mundelein (400 Townline Rd.).
- **Store-specific items exist:** The flyer marks some items "Available only at Mundelein." The footer says certain items are not available at all stores. This means an item in the flyer is not necessarily available at both stores.
- **Store selection is required online:** The online ordering app asks the user to select Buffalo Grove or Mundelein before shopping.
- **Online vs in-store price rule:** **Unknown.** No public statement was found that online prices match in-store shelf prices for both stores. Delivery/platform prices may differ.
- **No store selection in V1:** Without store selection, Grocery Bunny cannot say which Garden Fresh store a price applies to. The flyer is shared by both stores except for marked items, but availability and store-specific prices are not fully resolved.
- **ZIP-code pricing:** No evidence of ZIP-code-specific pricing was found. The main split is the two store locations. Do not assume ZIP-based pricing without evidence.

**Implication for V1:** Even if flyer data were approved, the two-store model and store-only items require clear store labeling. Grocery Bunny cannot treat a Garden Fresh flyer price as a verified local price for every user.

---

## 6. Reliability and freshness

| Topic | Finding |
| --- | --- |
| Update frequency | Flyer appears to be weekly (Wednesday-Tuesday). The page showed 12/23/26-12/29/26. No guaranteed publication time. |
| Stale content observed | On 2026-12-31, the weekly flyer page still showed and linked the 12/23/26-12/29/26 flyer, which had expired. No newer flyer was found. |
| Price consistency | Only sale prices appear for most items. Regular prices are mostly absent. |
| Product identifier stability | None on the flyer. Names can be ambiguous (for example "Jaffa Salads" with two flavors/prices). |
| Image URL stability | Flyer PDF URL changes with the ad date (for example `GFM-Ad-12_23.pdf`). Squarespace static URLs contain timestamps. Not stable per product. |
| Rate limits | Not published. Online site is a small retailer; do not assume it can handle automated traffic. |
| Access restrictions | Terms prohibit crawlers, robots, data mining, extraction, and aggregation. Main robot file disallows PDFs. |
| Shared catalog suitability | Poor. The flyer is not structured data and lacks stable product identifiers and regular prices. |

**Freshness recommendation:** If flyer data is ever used with permission, use the flyer validity dates as a hard limit. Do not show items after the sale end date. Check the weekly flyer page at least once per ad cycle. Because the page can lag, verify a new flyer exists before replacing old data. For online ordering data, no recommendation until an authorized API/feed exists.

---

## 7. Legal and operational feasibility

### Garden Fresh online terms of use

**Policy — prohibited (verified on 2026-12-31):**

- Using the application with crawlers, robots, data-mining or extraction tools, or any other functionality.
- Scanning or monitoring the application for data-gathering purposes, including pricing information.
- Accessing, monitoring, or copying content using a robot, spider, scraper, or automated means without express written permission.
- Aggregating current or previously offered deals or content with material from other sites or on a secondary site without express written permission.
- Reproducing, distributing, creating derivative works from, or publicly displaying content without permission.
- Deep-linking to any portion of the application without permission and hyperlinking without consent.

The terms say "using" includes access by crawlers, robots, data-mining, or extraction tools. The terms were last updated October 9, 2015, but they still state these restrictions.

### Website robot file

**Policy:** `www.gardenfreshmarket.com/robots.txt` disallows `/api/` and `/*.pdf$` for `User-agent: *`, among other paths. The flyer PDF is disallowed for crawlers. The online ordering subdomain did not serve a usable robot file; it returned the app shell. A missing robot file does not grant permission, especially because the terms prohibit automated access.

### Other restrictions

- No API partner program was found.
- No written permission or licensing path was found.
- A third-party Instacart storefront exists, but it is not an official Garden Fresh API. Instacart's terms prohibit scraping and require authorized interfaces. Prices there may not match Garden Fresh store prices.

**Action needed:** If Garden Fresh is important, ask the retailer directly for written permission and a data feed or API. Do not scrape the website, PDF, or online ordering app before that.

---

## 8. Technical implementation assessment

| Item | Assessment |
| --- | --- |
| Preferred collection method | None currently. With written permission, a retailer-provided structured feed or API is preferred. Manual flyer transcription is a fallback only if the owner accepts manual work and the legal risk is cleared. |
| Fallback method | Manual entry of selected flyer items, with source URL, ad dates, and page number. Not suitable for large catalogs or automated refresh. |
| Main technical challenges | Image-only PDF; no text layer; no UPC/SKU/product URL; missing regular prices; no per-item images; store-specific items; stale flyer page; no API; terms prohibit automation; robot file disallows PDFs. |
| Expected maintenance burden | High for manual entry; high for OCR/parsing and error checking. Weekly ad changes and flyer layout changes would require ongoing review. |
| Data normalization | Parse product name, brand, size, and unit from flyer text; manual verification required. Store sale price as sale price, not regular price. Keep flyer dates and store restrictions verbatim. Do not compute savings without a regular price. Create a stable source key only from verified attributes; otherwise leave it unmatched. |
| V1 suitability | Not suitable for initial implementation. |

---

## 9. Sample data verification

All samples were inspected on **2026-12-31** from the flyer PDF linked on the weekly flyer page. The flyer sale dates were **12/23/2026-12/29/2026** (expired on the research date). The flyer PDF has no text layer; observations were read from the page images.

| Sample type | Item / page | Observation | Source URL |
| --- | --- | --- | --- |
| Discounted product with regular price | Family Pack Gov't Insp. Boneless Chicken Breast, page 1 | $1.99/lb; small text says "Regular... $2.49 Lb."; no brand or UPC; no product URL | https://www.gardenfreshmarket.com/s/GFM-Ad-12_23.pdf (linked from https://www.gardenfreshmarket.com/weekly-flyer) |
| Discounted product without regular price | Fresh Green Cabbage, page 1 | 49¢/lb; product photo; no brand, package size, regular price, UPC, or product URL | Same flyer |
| Branded discounted product | Boar's Head Low Sodium Deluxe Roast Beef, page 1 | $12.99/lb; brand visible; no package size beyond "lb", no regular price, no UPC | Same flyer |
| Multi-buy promotion | Sweet Pineapple, page 1 | "2/$5 each"; no regular price or per-item terms beyond that text | Same flyer |
| Store-specific item | Barbacoa and Tamales, page 1 | "AVAILABLE ONLY AT MUNDELEIN LOCATION"; Barbacoa $9.99/lb; Tamales $9.99/half dozen | Same flyer |
| Incomplete information | Fresh Dill Pickles, page 1 | 99¢/lb; no brand, size, regular price, or product URL | Same flyer |
| Stale flyer page | Weekly Flyer page | On 2026-12-31 the page still said "SALES DATES: 12/23/26-12/29/26" and linked the expired PDF | https://www.gardenfreshmarket.com/weekly-flyer |
| Online ordering app | Products / location selector | Raw page is an app shell; location selector lists Buffalo Grove and Mundelein; no product data in raw HTML | https://shop.gardenfreshmarket.com/products |
| Terms restrictions | Terms of Use | Prohibits crawlers, robots, data mining, extraction, and aggregating current or previously offered deals without permission | https://shop.gardenfreshmarket.com/terms-and-conditions |
| Robot file | Main site robot file | `Disallow: /*.pdf$` and `Disallow: /api/` for all user agents | https://www.gardenfreshmarket.com/robots.txt |

**What this verifies:** The flyer is image-only and lacks most product and promotion fields. The page can be stale. Automated collection is prohibited by the terms.

**What this does not verify:** Online ordering product fields, stock, online vs in-store prices, or any hidden/partner data source.

---

## 10. Recommendation

**NOT RECOMMENDED.**

- Garden Fresh has no public API and no structured data feed.
- The only public promotion source is an image-only PDF with incomplete product fields, no stable IDs, mostly missing regular prices, and no per-item URLs or images.
- The online ordering site is browser-rendered and its terms prohibit crawlers, robots, data mining, extraction, and deal aggregation.
- The weekly flyer page can be stale after the sale period ends.
- Do not scrape or OCR the flyer for production without written permission. If Garden Fresh must be included in V1, request a retailer-provided feed and written permission first.

---

## 11. Sources

All sources accessed 2026-12-31.

- Garden Fresh Market weekly flyer page: https://www.gardenfreshmarket.com/weekly-flyer
- Current flyer PDF: https://www.gardenfreshmarket.com/s/GFM-Ad-12_23.pdf
- Garden Fresh Market home page: https://www.gardenfreshmarket.com/
- Store locator: https://www.gardenfreshmarket.com/store-locator
- Order online page: https://www.gardenfreshmarket.com/order-online
- Online ordering site: https://shop.gardenfreshmarket.com/products
- Online ordering FAQ: https://shop.gardenfreshmarket.com/faq
- Terms of Use: https://shop.gardenfreshmarket.com/terms-and-conditions
- Main site robot file: https://www.gardenfreshmarket.com/robots.txt
- Online ordering subdomain robot path (returns app shell, not a robot file): https://shop.gardenfreshmarket.com/robots.txt
- Instacart third-party storefront: https://www.instacart.com/store/garden-fresh-market/storefront
- Instacart terms (third-party platform restrictions): https://www.instacart.com/terms
- Flipp weekly-ad listing (third-party): https://flipp.com/en-us/mundelein-il/stores/garden-fresh-market
- Flipp FlyerKit API docs (partner access): https://api.flipp.com/flyerkit/v3.0/documentation
