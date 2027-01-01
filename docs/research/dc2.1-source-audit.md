# DC2.1.1 — Retailer Source and Permission Audit

**Audit date:** 2027-01-01  
**Scope:** Updated retailer scope for DC2.1 — Mariano's, Garden Fresh Market, Jewel-Osco, and Sam's Club. Walmart and Target are out of scope. Existing retailer research, DC1, and DC2 remain unchanged.  
**Mode:** Read-only audit. No scraper, retrieval harness, adapter, application code, schema, migration, dependency, deployment, or live infrastructure was changed. No CAPTCHA, bot challenge, login, or other access control was bypassed. Public pages, robots files, terms, and one public PDF were inspected as evidence only.

**Labels:**

- **Verified** — observed directly on 2027-01-01 in a public page, file, robots file, or terms document.
- **Existing research** — recorded in `docs/research/` on 2026-12-31 or 2027-01-01; not re-tested field by field here.
- **Unknown** — not established by available evidence.
- **Assumption / decision needed** — requires owner or legal confirmation.

This document is a technical and business-readiness audit, not legal advice.

---

## 1. Decision summary

**Approved for automated retrieval testing in DC2.1.2: none of the four retailers.**

| Retailer | Observed flyer format | Current flyer retrievable? | DC2.1 classification | Main reason |
| --- | --- | --- | --- | --- |
| **Mariano's** | Interactive web weekly ad (client app with image + item list). No PDF link found. | **No.** Page returned "We're having trouble getting your Weekly Ad right now." Current date range not verified. Store/account context is part of the ad flow. | **Require permission** — do not automate. | Website terms prohibit bots, crawlers, scrapers, and data-mining tools; license is personal, non-commercial; copying or commercial use needs prior written consent. |
| **Garden Fresh Market** | Direct **4-page PDF** linked from the weekly flyer page. Current file is 10.2 MB, 1368 × 936 pt pages, with a text layer and many embedded images. | **Yes.** Public link works without login or challenge: `/s/Garden_Fresh_177159-pl2n.pdf` (redirects to Squarespace storage). Page and PDF show sale dates **12/30/26–01/05/27**. | **Require permission** — do not automate yet. | Online ordering terms prohibit crawlers, robots, data mining, extraction, and deal aggregation; scope over the main-site flyer page is unclear. Robots file no longer disallows PDFs, but robots is not permission. |
| **Jewel-Osco** | Browser-based interactive weekly ad on `jewelosco.com`; store-specific flow; no verified PDF or plain deal list. | **Not verified.** Page returned an "Unsupported browser" shell; no current date range, PDF, or viewer host could be confirmed. | **Require permission** — do not automate. | Albertsons terms prohibit data extraction, scraping, mining, automated systems (robots, crawlers, offline readers), and commercial use without prior written approval. |
| **Sam's Club** | HTML product-listing page for the Instant Savings Book (filterable offers), not one flyer PDF or page-flipping book. Complete book file format unverified. | **No for automation.** Direct request hit a 307 redirect to `/are-you-human?url=...` bot challenge. Reader saw a listing with "Members-only price" and an offer ending Dec 27. Complete book without login not confirmed. | **Exclude** from DC2.1. | Access-control challenge, active membership required to receive Instant Savings, terms prohibit robots/spiders/agents for navigation or search and prohibit data mining; content license is personal, non-commercial only. |

**Bottom line for DC2.1.2:** do not start live retrieval against any of these sites. Garden Fresh is the only source where a current flyer PDF can actually be retrieved, and it is the best candidate to ask for written permission first. Until permission exists, build or test the retrieval harness only with synthetic or owner-owned files, or wait.

**DC2.1 follow-up outcome (2027-01-01):** The retrieval harness was built (test-only) and run against the source registry. Result: 4 blocked, 0 approved, 0 retrieved, 0 fixtures. The extraction harness has 0 real pages and 0 raw model outputs. **No source qualified for real flyer extraction testing; classifications below are unchanged.** Sam's Club does not qualify as a fourth source. See `docs/research/dc2.1-real-flyer-evaluation.md`.

---

## 2. Mariano's

**URL:** `https://www.marianos.com/weeklyad`  
**Owner:** The Kroger Co. family of stores.

### Flyer format and retrieval

- **Verified:** The official weekly ad URL loaded an error message on 2027-01-01: "We're having trouble getting your Weekly Ad right now. Please try again. Refresh Page." No PDF link, download control, or embedded viewer host appeared in the retrieved page.
- **Verified (official help):** Mariano's Weekly Ad Info says offers appear "on the page image or by scrolling the list of items." This points to a client-side page with an image viewer plus an item list, but the live viewer did not load in this audit.
- **Verified (official FAQ):** The Weekly Ad FAQ says a customer should have a digital account and a preferred store selected to view the ad. First-time visitors or people who clear browser history must choose a store. The ad shown depends on the selected store.
- **Verified (official FAQ):** New ads are available at midnight ET Wednesday, but for stores in Indiana (except southeast Indiana and Evansville), Illinois, and eastern Missouri, they are available at midnight ET Thursday.
- **Not verified:** the current ad date range, a working direct file URL, or access to the full ad without browser-side JavaScript and store context.
- **Existing research:** On 2026-12-31 the weekly ad page also showed a stale date ("December 9 - 15") or failed to load. Products and prices were verified on product pages instead; those product pages are also dynamic and store-specific.

**Retrieval conclusion:** **no current flyer file can be retrieved as a stable PDF or image set from public static HTML.** The page is dynamic, store-dependent, and failed during this audit. Do not automate it.

### Terms and permissions

- **Robots file (`https://www.marianos.com/robots.txt`) — Verified:** `User-agent: *` disallows `/*.pdf$`, checkout, locations, and several query patterns. It also says "Policy: Retrieval agents welcome. Training-only crawlers blocked." A separate long list of named crawlers is disallowed from `/`. The robots file does not grant copyright, caching, or commercial-use rights.
- **Website and App Terms (`https://www.marianos.com/i/terms/website-and-app`) — Verified:**
  - "Kroger grants you a limited, non-exclusive, non-transferable, revocable license to access and use the Kroger Sites and Content for your personal, non-commercial use."
  - "Except as expressly permitted by these Terms or applicable law, you may not copy, reproduce, modify, distribute, display, perform, publish, create derivative works of, sell, license, or otherwise exploit the Kroger Sites or Content without Kroger's prior written consent."
  - Prohibited use includes "Use any automated means, including bots, crawlers, scrapers, or data-mining tools, to access, collect, extract, or monitor information from the Kroger Sites" and attempts to circumvent access restrictions.
- **No specific caching clause** was found in the retrieved terms. The personal, non-commercial license and the copying/exploitation restriction are the main limits.
- **Robots vs terms:** the robots message about retrieval agents does not override the terms' ban on automated means and commercial use.
- **Existing research:** Kroger's public API acceptable-use rules separately prohibit cross-retailer price comparison and systematic gathering of API responses into a database. A Kroger partner contract is required for the API path; that is not a flyer-file permission.

**What permission is needed:** a Kroger partner agreement or written Kroger consent covering Mariano's stores and Grocery Bunny's automated collection, shared storage, cross-retailer comparison, commercial display, and caching/history.

### Geography, membership, dates, and conditions

- **Store selection required:** the weekly ad is tied to a selected store/division. Prices and offers vary by store.
- **Regional timing:** ad start time differs by state (Wednesday vs Thursday midnight ET in the listed states).
- **Membership/loyalty:** the FAQ does not say a loyalty card is required to view the ad. Weekly ad savings are described as automatically applied at checkout in store and online. Digital coupons and some rewards offers are separate and may require an account or clipping.
- **Offer conditions:** the terms say some promotions may not be available in all locations and may have additional eligibility requirements or restrictions. Offer-by-offer conditions, limits, and expiry dates could not be verified from the failed ad page.
- **Expiration:** weekly ad date range not verified on the audit date. Existing research indicates a weekly cycle; do not assume exact dates.

### Recommendation

**Require permission.** Do not include Mariano's in automated retrieval testing. Send a Kroger partner request and ask specifically whether Mariano's stores are covered and whether automated flyer retrieval, temporary storage, image processing, commercial display, and comparison are allowed.

---

## 3. Garden Fresh Market

**URL:** `https://www.gardenfreshmarket.com/weekly-flyer`  
**Stores:** Buffalo Grove (770 S. Buffalo Grove Rd.) and Mundelein (400 Townline Rd.), Illinois.

### Flyer format and retrieval

- **Verified:** The live weekly flyer page on 2027-01-01 links a PDF at `https://www.gardenfreshmarket.com/s/Garden_Fresh_177159-pl2n.pdf` and shows **SALES DATES: 12/30/26-01/05/27**.
- **Verified:** The link returns HTTP 302 to Squarespace static storage (`static1.squarespace.com/.../Garden_Fresh_177159.pdf`), then HTTP 200 with `content-type: application/pdf` and `content-length: 10243927` (about 10.2 MB). No login, CAPTCHA, or bot challenge was involved.
- **Verified by file inspection:** The current PDF has **4 pages**, each 1368 × 936 pt. It has a **real text layer** (about 2,824–3,503 characters per page) plus 125–156 embedded image objects per page. Metadata shows Adobe InDesign 17.4, created 2026-12-22.
- **Correction to earlier research:** The 2026-12-31 report described the flyer as image-only with zero extracted text. The 12/30/26–01/05/27 PDF is **not** image-only; text extraction works. The page is still visually dense and image-heavy, and layout still matters.
- **Verified PDF text:** Page 1 carries the sale dates "Wednesday, December 30th, 2026 Thru Tuesday, January 5th" and both store addresses. The footer says: "Not responsible for typographical or printing errors. We reserve the right to limit quantities. Certain items not available at all stores." Text extraction shows repeated content on pages 1/4 and 2/3; the visual layout was not inspected page by page.
- **Verified page behavior:** An earlier fetch of the same weekly-flyer page returned the older 12/23/26–12/29/26 PDF and dates; a live fetch returned the 12/30/26–01/05/27 version. This indicates caching or a page update between reads. The flyer page can lag behind the current sale week.
- **Existing research:** Prior flyer pages had no membership or loyalty price design, no coupon codes, and showed some store-specific items ("Available only at Mundelein") and quantity disclaimers. Those item-level details were not re-audited in the current PDF.

**Retrieval conclusion:** **yes, the current flyer is publicly retrievable as a direct PDF** without bypass. Technically it is the easiest of the four sources. Permission is still unresolved.

### Terms and permissions

- **Robots file (`https://www.gardenfreshmarket.com/robots.txt`) — Verified:** Squarespace robots file with a long list of named bots and `User-agent: *` in one group. It disallows `/config`, `/search`, account paths, `/api/`, `/static/`, various query formats, and similar paths. **It does not disallow `/s/` or PDFs.** The earlier 2026-12-31 report said `/*.pdf$` was disallowed; that rule is absent in the 2027-01-01 file. Robots rules are crawl instructions, not a content license.
- **Terms of Use (`https://shop.gardenfreshmarket.com/terms-and-conditions`) — Verified:** The document is on the online ordering site and refers to "the Application." It says "using" includes access with "crawlers, robots, data mining or extraction tools or any other functionality." It states users will not use the Application with those tools; will not scan or monitor the Application for data-gathering, pricing, or aggregate-offer information; will not access, monitor, or copy content using a robot, spider, scraper, or automated means without express written permission; and will not aggregate current or previously offered deals with material from other sites or on a secondary site without express written permission. It also says no downloading, copying, redistribution, retransmission, publication, or commercial exploitation of content without express permission.
- **Scope caveat — Unknown:** The terms are written for the online ordering "Application" (`shop.gardenfreshmarket.com`). The public marketing flyer page on `www.gardenfreshmarket.com` has no separate visible terms link besides a privacy policy. It is **not established** that these exact clauses govern the main-site flyer page, and it is also not established that automated use of the flyer is permitted. No written permission or licensing path was found.
- **Robots vs terms:** the current robots file no longer blocks the PDF path, but that does not grant permission for automated extraction, storage, or commercial use. The terms restrict crawlers and data extraction, so treat permission as **unclear at best**.

**What permission is needed:** direct written Garden Fresh permission covering automated retrieval of the weekly flyer PDF, temporary storage, page rendering/OCR/vision-model processing, storage of extracted promotion data, commercial display, and whether archived flyers may be retained. Ask whether a structured feed or API is available.

### Geography, membership, dates, and conditions

- **Stores:** two Illinois stores only (Buffalo Grove and Mundelein). Store-specific items exist; the current PDF footer says certain items are not available at all stores.
- **Membership:** no membership or loyalty program requirement was observed on the flyer page or in the current PDF text. Unknown whether any future offer requires one.
- **Dates:** sale dates are **12/30/2026–01/05/2027**, printed on the page and in the PDF. Treat the printed end date as a hard stop.
- **Conditions:** the current PDF footer includes typo disclaimer, right to limit quantities, and not available at all stores. Individual item conditions (limits, multi-buy, store-only items) still need item-level review. No coupon codes or membership conditions were observed in the page text.

### Recommendation

**Require permission.** Do not include Garden Fresh in automated retrieval testing yet. However, it is the best first permission request: the source is one public PDF, requires no login, and current sale dates are visible. If Garden Fresh grants written permission, this source can proceed directly to the DC2.1.2 retrieval harness. A manual one-time consumer download is not a substitute for permission for an automated commercial pipeline.

---

## 4. Jewel-Osco

**URL:** `https://www.jewelosco.com/weeklyad`  
**Owner:** Albertsons Companies, Inc.

### Flyer format and retrieval

- **Verified:** `https://www.jewelosco.com/weeklyad` returned HTTP 200 `text/html` but the page content was an "Unsupported browser" shell with navigation links (Deals, forU, Weekly Ad). No embedded deal list, PDF, or viewer URL was exposed.
- **Verified:** Store-specific weekly ad entry points exist via `set-store` URLs with a `storeId` and `target=weeklyad` (for example store 3176, Chicago). Indexed pages show "Weekly Ad," "Print," and "Share" controls and a "Viewing Ad for" store address.
- **Existing research / indexing:** Search indexing labels the weekly ad as "Flipp," but the actual embedded viewer host and vendor could not be confirmed from the official page. The "Print" control is not evidence of a downloadable PDF.
- **Not verified:** current ad date range. Search-indexed third-party copies disagreed (one showed Dec 26–Jan 1 for a Chicago ad; another showed Dec 30–Jan 5 for Evanston). Those are not authoritative.
- **Existing research:** DC1 noted Jewel-Osco weekly ad and product pages are store- or ZIP-specific, and product pages showed name, brand, image, size, sale price, "sale valid through" date, "Your Price," "Original Price," unit price, and clipped offers. The ad is not a static national file.

**Retrieval conclusion:** **no verified public flyer file or stable HTML deal list.** The ad is a store-specific interactive web experience that did not render in the audit reader. Do not automate it.

### Terms and permissions

- **Robots file (`https://www.jewelosco.com/robots.txt`) — Verified:** `User-agent: *` allows `/` then disallows account, mylist, delivery-subscription, justforu coupon/reward paths, and customer-account paths. It does **not** disallow `/weeklyad` or PDFs. A distinct weekly-ad host was not verified, so only the main host robots file was checked.
- **Albertsons Companies Terms of Use (`https://www.albertsonscompanies.com/about-us/our-policies/terms-of-use.html`) — Verified:**
  - Section 3 grants a personal, non-exclusive, limited license to access/use Content and to "download, print and store portions of the Content that you select," only for "your own personal, non-commercial use (unless we provide prior written authorization)." It forbids copying/posting on a network computer, transmitting, distributing, publishing, displaying, or making the Content available, and forbids modifying or removing notices.
  - Section 18(b) prohibits commercial use without the Company's prior written approval in each instance (with a narrow online-ordering exception not relevant here).
  - Section 18(c) prohibits access with "any data extraction, scraping, mining, or other data gathering tools," creating a database by systematically downloading or storing Content, or otherwise scraping, collecting, storing, or using Content including product listings, descriptions, prices, or images, unless expressly authorized by the Terms or a fully executed written agreement. A narrow search-engine indexing exception does not apply to Grocery Bunny.
  - Section 18(d) prohibits using or launching any automated system including robots, spiders, crawlers, extensions, add-ons, plug-ins, apps, or offline readers, except assistive screen readers or with prior written authorization.
  - Section 14 says permission for uses not expressly authorized must be obtained in advance and in writing. No separate "cache" clause was found.
- **Robots vs terms:** the robots `Allow: /` rule is a crawl directive, not authorization. The terms independently prohibit scraping and automated access.

**What permission is needed:** direct written Albertsons agreement or an authorized partner feed covering automated collection, temporary storage, image processing, commercial use, shared display, and any cross-retailer comparison. An affiliate link program is not a data license.

### Geography, membership, dates, and conditions

- **Store/ZIP specificity:** the weekly ad is store-specific. A store must be chosen; offers can vary by store and region.
- **for U loyalty:** browsing the ad appears separate from membership. Jewel-Osco's forU FAQ says membership is free and offers extra savings; account-linked offers must be added/selected and require the loyalty phone number at checkout. Offers added to an account are for the selected store and availability can differ by location.
- **Dates/conditions:** not verified from the live ad during this audit. Individual offer dates, limits, and conditions must be read per offer and stored verbatim.
- **Current sale week:** unverified; do not use third-party dates as truth.

### Recommendation

**Require permission.** Do not include Jewel-Osco in automated retrieval testing. Send a written request to Albertsons or pursue an authorized partner feed. Keep Jewel-Osco out of DC2.1 unless that permission or feed is granted.

---

## 5. Sam's Club Instant Savings Book

**URL:** `https://www.samsclub.com/browse/instant-savings-book/6930116`  
**Owner:** Sam's Club (Walmart Inc. family).

### Format and retrieval

- **Verified:** A direct request to the requested URL returned **HTTP 307** to `/are-you-human?url=L2Jyb3dzZS9pbnN0YW50LXNhdmluZ3MtYm9vay82OTMwMTE2&uuid=...` — an anti-bot human check. This audit did **not** attempt to bypass it.
- **Verified via reader:** A reader that obtained the page saw an **HTML product-listing page** titled "Instant Savings Staging (3+)" with filters for Price, Departments, Product type, Savings, Product rating, Brand, and Sort, plus department links (Savings Center, Grocery & Household, Baby, Health & Beauty, Home & Outdoor, Electronics & Office, Fashion, New You Essentials, Express Delivery). It is a filterable catalog listing, **not a single PDF or page-flipping book**.
- **Verified on that page:** At least one offer showed "Instant Savings" and "**Members-only price**" with "$4 off" and "**Ends Dec 27**" (already past on 2027-01-01). Other listings were regular-priced items. The page heading includes "Staging," and "Prices may vary in club and online."
- **Unknown:** a complete book file format, a book-wide date range, and whether the complete Instant Savings Book can be viewed without signing in. The help center reportedly points to viewing/downloading the most recent book, but the download page returned "Access Denied" during research. A related January 2027 deals page described Dec 30–Jan 24 pricing, but that does not verify the requested book's dates.

**Is the Instant Savings Book a flyer equivalent?** Only in a loose sense. It is a rolling member-discount program presented as a filterable HTML listing. It is not a fixed weekly circular PDF, and it is not a stable, public, non-member publication. Sam's Club itself describes Instant Savings as discounts loaded to a member's card and automatically redeemed at checkout when an eligible item is scanned. It cannot be treated as an open flyer source.

### Terms and permissions

- **Robots file (`https://www.samsclub.com/robots.txt`) — Verified:** `User-agent: *` disallows `/login`, `/account`, `/orders`, `/search`, `/checkout/`, `/cart`, tracking paths, and `*SCDC=1*`. It has **no specific rule naming** `/browse/instant-savings-book` or PDFs. That absence is not permission; the terms separately restrict tools and data collection.
- **Terms and Conditions (`https://www.samsclub.com/content/terms-and-conditions`) — Verified:** The terms apply to members and non-members. Relevant clauses:
  - Access, viewing, downloading, and printing of Contents is allowed "for your personal, non-commercial use only" for as long as you are permitted by Sam's Club, with conditions to retain notices and not modify or redistribute. "The content and software on this Site may be used only as a shopping resource."
  - "You agree, further, not to use or attempt to use any engine, software, tool, agent or other device or mechanism (including without limitation browsers, spiders, robots, avatars or intelligent agents) to navigate or search this Site other than the search engine and search agents available from samsclub.com on this Site and other than generally available third party web browsers..."
  - "NO DATA COLLECTION: Your use of the Site must not involve any data matching or data mining..."
  - No clause grants commercial reuse, automated collection, caching, or resale rights. No express "caching" clause was found.
- **Access-control challenge:** the `/are-you-human` redirect is an access restriction. Do not automate around it. The bot challenge plus the terms mean automated collection is not permitted.

**What permission would be needed:** a written Sam's Club/Walmart partnership or licensed data agreement covering the Instant Savings program, automated retrieval, storage, image processing, commercial display, and membership-gated offer data. There is no self-serve permission path. Even with a data agreement, member-only prices and card-loaded offers need explicit handling.

### Membership, geography, dates, and conditions

- **Membership required:** Sam's Club help says an active membership is required to receive Instant Savings; offers are electronically loaded to the member's card; a home club must be selected for offers to show. The listing displays "Members-only price" labels.
- **Geography:** offers may vary by club location and may not be available at all locations or online. Help sources conflict on Puerto Rico (one says U.S. and Puerto Rico; another says U.S. excluding Puerto Rico); the terms warn offers may not be available to Puerto Rico cardholders. Treat location eligibility as club-specific and unresolved.
- **Dates:** offer-level end dates appear on listings (observed "Ends Dec 27" on 2027-01-01). A book-wide expiry was not verified. Expired or not-yet-active offers cannot be redeemed.
- **Conditions:** offers may be single-use or allow multiple redemptions; each offer's limit applies. Instant Savings is automatically applied with a membership card on an eligible item; it is not a general shelf-price discount. Item-level exclusions and limits vary.
- **Page state risk:** the retrieved title "Instant Savings Staging (3+)" and the Dec 27 end date on Jan 1 suggest a staging or stale listing. The page should not be treated as a current complete book without login and verification.

### Recommendation

**Exclude from DC2.1.** Do not automate Sam's Club. It combines a bot challenge, membership-gated offers, personal non-commercial terms, and no verified public flyer file. Revisit only if Sam's Club/Walmart offers a written partnership or licensed feed. Do not call the Instant Savings Book an approved flyer source.

---

## 6. Cross-cutting permissions findings

The four sites use similar restrictions. The differences are mostly in how strong the evidence is.

| Use | Mariano's | Garden Fresh | Jewel-Osco | Sam's Club |
| --- | --- | --- | --- | --- |
| Automated retrieval of flyer or listing | **Prohibited by terms** (bots, crawlers, scrapers, data-mining tools); robots text welcomes retrieval agents but is not a license | **Prohibited in online-application terms** (crawlers, robots, data mining, extraction); scope over main flyer page unclear; robots allows path | **Prohibited by terms** (data extraction, scraping, mining, automated systems, crawlers, offline readers) | **Prohibited by terms** (spiders, robots, agents, data mining) and blocked by human challenge |
| Temporary storage / caching | Personal, non-commercial license only; copying needs prior written consent; no specific cache clause | No downloading/copying/redistribution without express permission; no caching permission found | Personal download/print/store of selected Content only; no systematic storage or database building; no specific cache clause | Personal, non-commercial use only; no caching permission found |
| Image processing / OCR / sending to a vision model | Not granted; copying/derivative works need written consent | Not granted; extraction tools and commercial exploitation restricted; scope unclear | Not granted; data extraction and automated processing prohibited; commercial use needs written approval | Not granted; automated tools and data mining prohibited; bot challenge blocks access |
| Commercial use / comparison app | **Prohibited without prior written consent** (personal, non-commercial license) | **Prohibited without express permission** in Application terms; scope unclear | **Prohibited without prior written approval** | **Prohibited**; personal, non-commercial only |
| Shared catalog / price history | Not permitted absent a Kroger partner agreement | Not permitted absent written permission | Not permitted absent a written Albertsons agreement | Not permitted absent a written Sam's/Walmart agreement |
| Robots.txt status | Disallows `/*.pdf$`; allows general paths with named-crawler blocks; says retrieval agents welcome | No PDF or `/s/` disallow now; other paths disallowed | Allows `/` with account/coupon exclusions | No ISB-specific disallow; human challenge applies separately |

**Key conclusions:**

1. **Public visibility is not permission.** All four sources are viewable by a shopper, and all four restrict automated collection or commercial reuse in their terms.
2. **Robots.txt is not a license.** A permissive robots file (Garden Fresh, Jewel-Osco) does not override terms that prohibit scraping, data mining, or commercial reuse.
3. **Sending flyer images to a vision model is processing and copying.** It needs to be covered by permission, along with temporary storage and derived promotion data. The DC2 finding that the OpenRouter free route may train on or retain prompts adds a separate privacy check for any real flyer or internal test image.
4. **No source grants a shared catalog, price history, or cross-retailer comparison right today.** Those require a contract or written consent.
5. **Sam's Club is different in kind.** It is membership-gated, has a bot challenge, and is not a single public circular.

---

## 7. Recommendations and next steps

### Classification

| Classification | Sources | Meaning for DC2.1.2 |
| --- | --- | --- |
| **Proceed to automated testing** | **None** | No live retailer site is approved for automated retrieval. Do not build or run a live fetcher against any of the four URLs yet. |
| **Require written permission** | **Garden Fresh Market** (first request), **Mariano's / Kroger**, **Jewel-Osco / Albertsons** | Contact the retailer or parent company in writing. Do not retrieve or process flyer data automatically until permission covers the intended uses. |
| **Exclude** | **Sam's Club** | Do not include in DC2.1 or DC2.1.2. Revisit only with a written Sam's Club/Walmart partnership or licensed feed. |

### Recommended order of work

1. **Request permission from Garden Fresh Market first.** It is the only retailer with a current, directly retrievable PDF (12/30/26–01/05/27), no login, and no bot challenge. Ask for written permission covering automated retrieval, temporary storage, page rendering, OCR, vision-model processing, extracted deal storage, commercial display, and whether current or archived flyers may be kept. Also ask whether a structured feed is available. This gives the best chance of starting DC2.1.2 soon.
2. **Open a Kroger partner conversation for Mariano's.** The weekly ad is not directly retrievable, and the public website/API cannot be used for this use case. Confirm Mariano's coverage in the partner contract.
3. **Request written permission or a partner feed from Albertsons for Jewel-Osco.** Until then, Jewel-Osco stays out of DC2.1.
4. **Exclude Sam's Club.** The Instant Savings Book is not a suitable flyer source for automated testing. Do not bypass the human check or use member login for collection.
5. **Do not start DC2.1.2 live retrieval yet.** If the harness must be built now, use only synthetic images or owner-owned fixtures, and keep the live-source adapters disabled until a written permission record exists. Do not fetch Garden Fresh automatically on the assumption that a public PDF equals permission.

### Questions to ask in every permission request

- May Grocery Bunny retrieve the flyer automatically on a schedule or on demand?
- May flyer files and rendered page images be stored temporarily? For how long?
- May pages be rendered, OCR'd, and sent to a third-party vision model for structured extraction? Which providers and data-retention terms are acceptable?
- May extracted prices, conditions, dates, and item details be stored in a shared catalog and shown to users?
- May the data be used commercially in a consumer deal app and compared with other retailers?
- May product images or flyer images be shown, cached, resized, or hotlinked?
- Which stores, banners, and ZIP codes are covered?
- What attribution, disclaimers, or removal duties apply when the agreement ends?
- For Sam's Club only: can a licensed data feed cover member-only Instant Savings offers without scraping? (Not pursued unless Sam's Club offers it in writing.)

### Impact on DC2 (synthetic test) and DC1

- The DC2 synthetic flyer result is unchanged: Particle-1 and Gemma 4 26B passed the synthetic extraction test at reported cost `$0`. That test did not use any retailer's flyer.
- **DC2.1 real flyer evaluation is blocked.** With no approved sources, the retrieval manifest has 0 fixtures and the extraction harness has 0 raw model outputs. No real flyer was scored, and neither model has a real flyer ranking yet. The retrieval and extraction harnesses are ready for use only after written permission is recorded. See `docs/research/dc2.1-real-flyer-evaluation.md`.
- **Sam's Club does not qualify as a fourth flyer source.** It remains excluded: human-check redirect, membership-loaded offers, HTML listing instead of one public flyer file, and restrictive terms.
- DC1's warning still applies: a successful extraction test does not establish permission to collect or reuse retailer flyer data. This audit confirms that no updated retailer currently provides a clear permission for automated flyer retrieval and commercial use.
- The existing retailer research files for Mariano's, Garden Fresh, Walmart, and Target are retained. Two details changed in this audit: Garden Fresh's current robots file no longer disallows PDFs, and the current Garden Fresh PDF has a text layer. The updated scope also drops Walmart and Target.

---

## 8. Sources checked (2027-01-01)

### Mariano's / Kroger

- Weekly ad: `https://www.marianos.com/weeklyad`
- Weekly Ad FAQ: `https://www.marianos.com/hc/help/faqs/ways-to-save/weekly-ads`
- Weekly Ad Info: `https://www.marianos.com/savingsoverview/weekly-ad-info`
- Robots file: `https://www.marianos.com/robots.txt`
- Website & App Terms: `https://www.marianos.com/i/terms/website-and-app`
- Kroger acceptable use (existing research reference): `https://developer.kroger.com/documentation/public/getting-started/acceptable-use`

### Garden Fresh Market

- Weekly flyer page: `https://www.gardenfreshmarket.com/weekly-flyer`
- Current flyer PDF: `https://www.gardenfreshmarket.com/s/Garden_Fresh_177159-pl2n.pdf`
- Resolved PDF file: `https://static1.squarespace.com/static/5fc93bdf79153464d5072fc4/t/6b348556eec36159d1c81573/1798604118346/Garden_Fresh_177159.pdf`
- Robots file: `https://www.gardenfreshmarket.com/robots.txt`
- Online ordering Terms of Use: `https://shop.gardenfreshmarket.com/terms-and-conditions`
- Store locator: `https://www.gardenfreshmarket.com/store-locator`

### Jewel-Osco / Albertsons

- Weekly ad: `https://www.jewelosco.com/weeklyad`
- Robots file: `https://www.jewelosco.com/robots.txt`
- Albertsons Terms of Use: `https://www.albertsonscompanies.com/about-us/our-policies/terms-of-use.html`
- for U FAQ: `https://www.jewelosco.com/faq/foru.html`
- Existing DC1 research references for Jewel-Osco weekly ad and product pages

### Sam's Club

- Instant Savings Book URL: `https://www.samsclub.com/browse/instant-savings-book/6930116`
- Robots file: `https://www.samsclub.com/robots.txt`
- Terms and Conditions: `https://www.samsclub.com/content/terms-and-conditions`
- Instant Savings program help: `https://help.samsclub.com/app/answers/detail/a_id/520`
- Instant Savings offer details: `https://help.samsclub.com/app/answers/detail/a_id/526/~/instant-savings-offer-details`
- Instant Savings program FAQ: `https://help.samsclub.com/app/answers/detail/a_id/1130/~/sam%E2%80%99s-club-instant-savings%E2%84%A2-program-faq`
- Book download page referenced by help (returned Access Denied): `https://help.samsclub.com/app/answers/detail/a_id/2909`

### Repository files reviewed

- `AGENTS.md`
- `docs/research/retailer-comparison.md`
- `docs/research/retailer-marianos.md`
- `docs/research/retailer-garden-fresh.md`
- `docs/research/retailer-walmart.md` (out of scope now; retained for history)
- `docs/research/retailer-target.md` (out of scope now; retained for history)
- `docs/research/dc1-retailer-data-source-readiness.md`
- `docs/research/dc2-free-vision-model-feasibility.md`
- `docs/research/dc2-test-kit/README.md` and kit scripts

### Evidence limits

- Pages that block non-browser readers or fail to render (Mariano's weekly ad, Jewel-Osco weekly ad, Sam's Club book download) could not be fully inspected. Their current ad date ranges and full offer lists remain unverified.
- No account, membership login, partner key, or written contract was available or used.
- Public pages were read as a shopper only. The Sam's Club human check was not bypassed. No automated collection was run against any retailer site.
- Terms can change. Recheck all terms and robots files before sending any permission request or starting collection.
