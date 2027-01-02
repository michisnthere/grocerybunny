# DC4.1 — Garden Fresh Market Source & Retrieval Feasibility

**Research date:** 2027-01-02 (UTC)  
**Phase:** DC4 — First Retailer Proof of Concept  
**Mode:** Investigative research only. No scraper, retrieval pipeline, extraction pipeline, adapter, application code, schema, migration, dependency, database, or deployment was created or changed. One current public flyer PDF was fetched once into a temporary location for feasibility inspection and then deleted. No retailer-owned file or extracted dataset was committed.

**Labels used in this report:**

- **Verified:** Observed directly on 2027-01-02 from the cited official page, robots file, terms page, or PDF.
- **Existing research:** Recorded in earlier Garden Fresh research in this repository; not all details were re-measured here.
- **Unknown:** Not established by the evidence reviewed.
- **Interpretation:** A technical or policy reading that needs owner or legal confirmation.

This is a technical and source-feasibility report, not legal advice.

---

## 1. Executive summary

Garden Fresh Market publishes a current weekly flyer as a direct PDF on its official website. On 2027-01-02, the live weekly flyer page and homepage linked `/s/Garden_Fresh_177159-pl2n.pdf` and showed **SALES DATES: 12/30/26-01/05/27**. The link redirected to Squarespace static storage and returned a PDF without login, CAPTCHA, or bot challenge.

The current flyer is a **4-page PDF** of about **10.2 MB**. It has a text layer that can be extracted, while remaining visually dense and image-heavy. It covers both Garden Fresh locations (Buffalo Grove and Mundelein), includes store-specific conditions, and has a short Wednesday-to-Tuesday sale window.

The permission position is **partly clear and partly unresolved**:

- The main marketing site publicly offers the flyer and says “Download our weekly flyer.” The main site has no visible Terms of Use link; its footer and sitemap show only a Privacy Policy.
- The separate online-ordering site at `shop.gardenfreshmarket.com` has Terms of Use that prohibit crawlers, robots, data-mining or extraction tools, copying/downloading, and aggregating current or previously offered deals without express written permission. Those terms are written for the online-ordering “Application.”
- It is **unknown** whether those online-ordering terms are intended to govern the main-site flyer page. It is also **unknown** whether Garden Fresh permits automated retrieval, AI-assisted extraction, temporary storage, or retention of extracted deal data from the flyer.
- The main-site `robots.txt` does **not** disallow `/weekly-flyer` or `/s/`. Robots rules are crawl instructions, not a content licence or permission.

**Recommendation:** **Proceed with limitations** for DC4.2 only: use this single, currently published flyer for a minimal controlled extraction-feasibility experiment under a manual single-flyer basis, with no automated retrieval, no recurring collection, no production storage, and no derived dataset committed. Seek written clarification from Garden Fresh before any automated retrieval, repeated extraction, saved-snapshot retention, or deal aggregation.

---

## 2. Exact official source and source identity

### Official website and operator

- **Official website:** [https://www.gardenfreshmarket.com](https://www.gardenfreshmarket.com)
- **Official weekly flyer page:** [https://www.gardenfreshmarket.com/weekly-flyer](https://www.gardenfreshmarket.com/weekly-flyer)
- **Official homepage:** [https://www.gardenfreshmarket.com/](https://www.gardenfreshmarket.com/)
- **Official store locator:** [https://www.gardenfreshmarket.com/store-locator](https://www.gardenfreshmarket.com/store-locator)

**Verified:** The site identifies Garden Fresh Market as a family-owned grocery business with two Illinois stores:

- **Buffalo Grove:** 770 S. Buffalo Grove Rd., Buffalo Grove, IL 60089 — (847) 394-1100
- **Mundelein:** 400 Townline Rd., Mundelein, IL 60060 — (847) 949-9210

The site links its official social accounts and online-ordering subdomain. The flyer PDF footer carries the same two store addresses and `WWW.GARDENFRESHMARKET.COM`.

**Source identity:** This Garden Fresh Market is the Illinois grocery operator at the two addresses above. Other businesses with similar names are not treated as the same source. No terms or content from another “Garden Fresh” business are attributed to this retailer.

### Current flyer link

- **Flyer page link (official):** `https://www.gardenfreshmarket.com/s/Garden_Fresh_177159-pl2n.pdf`
- **Live page sale-date text:** `SALES DATES: 12/30/26-01/05/27`
- **Homepage:** Also links the same PDF and says “Download our weekly flyer.”

**Verified:** An initial cached page read returned the earlier 12/23/26–12/29/26 flyer link. A live fetch of the official page and homepage returned the 12/30/26–01/05/27 link above. The earlier cached file was not used or inspected and was deleted. This confirms the page and search caches can lag behind the live flyer.

### Hosting and provider

- **Website platform:** Squarespace. The robots file begins with `# Squarespace Robots Txt`; the weekly-flyer HTML is a Squarespace page.
- **PDF redirect destination (observed on 2027-01-02):**  
  `https://static1.squarespace.com/static/5fc93bdf79153464d5072fc4/t/6b348556eec36159d1c81573/1798604118346/Garden_Fresh_177159.pdf`
- **Response headers:** HTTP 200, `content-type: application/pdf`, `content-length: 10243927`, served through Squarespace/Fastly CDN.

**Interpretation:** The flyer is a normal PDF hosted on the retailer’s Squarespace site and CDN. No separate embedded flyer viewer or third-party flyer platform was found on the official source path. Third-party flyer sites found in search results are independent copies and are not used as the official source.

---

## 3. Flyer format and availability

| Item | Finding | Basis |
| --- | --- | --- |
| Current flyer available? | **Yes**, as of 2027-01-02 UTC | **Verified** from live weekly-flyer page and homepage |
| Format | PDF, version 1.6 | **Verified** from downloaded file |
| Direct document URL? | **Yes**, `/s/Garden_Fresh_177159-pl2n.pdf` redirects to Squarespace static PDF | **Verified** from page link and HTTP headers |
| File size | 10,243,927 bytes (about 9.77 MiB / 10.2 MB) | **Verified** from HTTP headers and downloaded file |
| SHA-256 of retrieved copy | `35f64987d884cc7ef50a49d24ebd8d85c6d96573df4565f010270a40d78213cc` | **Verified** by local hash before deletion |
| Page count | 4 pages | **Verified** from PDF structure and URL text extraction |
| Sale dates on page | Wednesday, December 30, 2026 through Tuesday, January 5, 2027 | **Verified** from PDF text and live page |
| Text layer | Text content extracted successfully from the PDF; pages are still image-heavy | **Verified** by URL text extraction and 353 image-object occurrences in file analysis |
| Location coverage | Both Buffalo Grove and Mundelein appear in the flyer; some items are marked store-specific | **Verified** from PDF text |
| Regional flyer? | No separate regional flyer link found on the official weekly-flyer page; one shared PDF covers both stores, with Mundelein-only conditions inside | **Verified** for the official page; other regional variants not found |
| Embedded viewer? | No; direct page link to PDF | **Verified** |
| Historical/archive page | An older `weekly-flyer-1` page exists with older links, but it is not the current flyer source | **Verified**; not used |

**Existing research:** The earlier DC2.1 audit recorded the current PDF as 1368 × 936 pt per page and about 2,824–3,503 extracted characters per page, with Adobe InDesign metadata. Those details were not re-measured in this pass.

**Reliability issue:** The PDF filename changes each week. The page can return a cached or lagging flyer. Any future retrieval must verify the live page text/dates and the PDF's own sale dates before treating a flyer as current.

---

## 4. Retrieval path and technical findings

### Path used

1. Open the official weekly-flyer page: [https://www.gardenfreshmarket.com/weekly-flyer](https://www.gardenfreshmarket.com/weekly-flyer).
2. Read the live page link: `https://www.gardenfreshmarket.com/s/Garden_Fresh_177159-pl2n.pdf`.
3. Request the PDF once with a single direct GET. It returned HTTP 302 to the Squarespace static PDF URL, then HTTP 200 with `application/pdf`.
4. Save the single PDF only in temporary storage (`/tmp`) for feasibility inspection. No file was added to the repository.
5. Record URL, retrieval time, size, hash, format, page count, and sale dates.
6. Delete the temporary PDF and temporary HTML after inspection.

### Technical observations

- **No access control bypass:** No login, CAPTCHA, payment, or anti-bot challenge was encountered. No alternate host was used to evade restrictions.
- **No login or session state:** The flyer link is public and does not require a Garden Fresh account.
- **One current flyer only:** No additional flyers, historical flyers, or other documents were kept. An earlier cached page link to the previous week's flyer was discarded without inspection.
- **Direct URL is temporary:** The `/s/...pdf` path points to a Squarespace asset with an ID/timestamp. It is not a stable permanent product URL.
- **No official API or feed found:** No JSON or other structured weekly-ad feed was seen on the official source path.
- **Page rendering:** The PDF is multi-page and visually dense. Product blocks, price text, units, and images are mixed. Layout varies between pages and between item blocks.
- **Extraction feasibility:** Text extraction works, so pure OCR may not be required for every field. However, extracted text order can be fragmented and mixed with disclaimers and multi-column blocks. A layout-aware or vision-assisted check may still be needed for reliable item/price pairing. This pass did not measure model accuracy.

---

## 5. Permission and restrictions assessment

### Applicable documents reviewed

1. **Main-site Privacy Policy:** [https://www.gardenfreshmarket.com/privacy-policy](https://www.gardenfreshmarket.com/privacy-policy)  
   **Verified:** Effective June 2026. It describes collection of website usage information, cookies, analytics, third-party service providers, and contact details. It does **not** grant permission to retrieve, extract, store, or reuse flyer content.

2. **Main-site robots file:** [https://www.gardenfreshmarket.com/robots.txt](https://www.gardenfreshmarket.com/robots.txt)  
   **Verified:** Squarespace-generated file. The listed paths do not include `/weekly-flyer` or `/s/`. It disallows paths such as `/config`, `/search`, `/account/`, `/api/`, and `/static/`, plus certain query formats. No rule was found blocking the weekly flyer or its PDF path.

3. **Online-ordering Terms of Use:** [https://shop.gardenfreshmarket.com/terms-and-conditions](https://shop.gardenfreshmarket.com/terms-and-conditions)  
   **Verified:** Last updated October 9, 2015. The document governs the “Application,” defined around `https://shop.gardenfreshmarket.com`, its mobile web/app/touch versions, and any sites that reference these Terms of Use. Relevant restrictions include:
   - “Using” includes access by crawlers, robots, data mining, extraction tools, or similar functionality.
   - Users agree not to use the Application with crawlers, robots, data mining, or extraction tools.
   - Prohibited conduct includes accessing, monitoring, or copying content from the Application using robots, spiders, scrapers, automated means, or manual processes without express written permission.
   - Prohibited conduct includes aggregating current or previously offered deals or content.
   - The licence is limited, personal, nontransferable, and revocable; downloading, copying, redistribution, retransmission, or exploitation without express permission is restricted.
   - The terms also restrict scanning or monitoring the Application for pricing or aggregate-offer data.

4. **Main-site Terms of Use:** **Not found.** The visible main-site navigation/footer and `sitemap.xml` list only the Privacy Policy, not a separate Terms of Use page.

### Key permission distinctions

- **Confirmed:** The official main-site page publicly offers the PDF and says “Download our weekly flyer.” Manual personal viewing is available without login or challenge.
- **Confirmed:** The online-ordering Application’s Terms of Use prohibit crawlers, robots, scrapers, extraction tools, copying/downloading, and deal aggregation without express written permission.
- **Unresolved:** Whether the online-ordering Terms of Use govern the separate main marketing site and its flyer PDF. The main site does not link those terms, and the terms define “Application” around `shop.gardenfreshmarket.com` and sites that reference them.
- **Unresolved:** Whether Garden Fresh permits automated retrieval, AI-assisted extraction, temporary storage, saved snapshots, or retention of derived deal data from the main-site flyer.
- **Unresolved:** Whether any separate terms apply from Squarespace or from any other service provider. No separate flyer-viewer provider terms were found on the page path.
- **Not a permission:** Public accessibility and robots-file allowance do not grant a content licence, extraction permission, or retention right.

**Interpretation:** Do not treat the flyer as approved for automated collection or production extraction. For a single, household-initiated proof-of-concept inspection, the official download invitation is enough to justify one temporary manual-equivalent retrieval and minimal inspection, but the unresolved terms scope is a real limitation. Seek written clarification before repeating, automating, storing, or building around this source.

---

## 6. Activity-by-activity permission matrix

| # | Activity | Evidence | Classification | Constraint / note |
| --- | --- | --- | --- | --- |
| 1 | Manual viewing | Public official page and PDF; no login or challenge; main site has no visible Terms of Use | **Permitted / available on the main site** | Shop Terms scope for main site is unresolved |
| 2 | Manual download | Homepage says “Download our weekly flyer”; direct PDF link; main-site Terms not found | **Appears invited on main site, with scope caveat** | Shop Terms restrict downloading/copying of the Application content if they apply |
| 3 | Automated retrieval | robots allows paths; shop Terms prohibit robots/crawlers/automated access; main site silent | **Unresolved / not authorized; treat as restricted until clarified** | Do not build crawlers, schedulers, or repeated fetching |
| 4 | Temporary storage | Single temporary copy needed for inspection; main site silent; shop Terms restrict copying if applicable; owner max is 7 days | **Limited temporary storage only for this inspection** | Deleted after inspection; do not commit or retain |
| 5 | AI-assisted extraction | Main site silent; shop Terms prohibit extraction tools and derivative works if applicable; OD-17 requires evidence-based review | **Unresolved** | No pipeline or model-accuracy testing in DC4.1; seek clarification before repeated extraction |
| 6 | Retention and use of extracted deal information | Main site silent; shop Terms prohibit aggregating current or previously offered deals if applicable; owner limits are 30 days for extracted data and price observations | **Not established** | Assume not authorized for production storage/aggregation until clarification; do not create derived dataset now |

**Summary:** Manual viewing and the single official download are defensible on the main-site evidence. Automated retrieval, AI extraction at scale, retention of derived deal data, and cross-retailer aggregation are **not confirmed** and face confirmed restrictions on the related online-ordering site.

---

## 7. Flyer inspection findings (if obtained)

**Obtained:** Yes — one current flyer for sale dates **12/30/26–01/05/27** was retrieved once on 2027-01-02 and inspected only for feasibility.

| Inspection question | Finding |
| --- | --- |
| File format / pages | PDF 1.6, 4 pages, about 10.2 MB |
| Text selectable? | **Yes at the extraction level** — text content was extracted; the PDF also contains 353 image-object occurrences and is visually dense |
| Product names legible? | Text extraction showed product and brand text, but item blocks are fragmented and intermixed with layout labels; visual check is still needed |
| Prices legible? | Sale prices and some regular-price text appear in extracted content; not all items show regular prices |
| Units legible? | Units and multi-buy forms appear (for example `Lb.`, `Each`, `Kg.`, multi-buy prices); units are not standardized |
| Promotion conditions | Sale dates, store-specific conditions, and footer disclaimers are present; item-level conditions are not uniformly structured |
| Layout variation | **Yes** — dense multi-column grocery blocks, department sections, large images, and varying item-block shapes across 4 pages |
| OCR / vision needed? | Text layer helps, but layout pairing and price/unit association likely need layout-aware parsing or vision assistance; this pass did not measure accuracy |
| Location-specific conditions? | **Yes** — flyer covers Buffalo Grove and Mundelein and includes “AVAILABLE ONLY AT MUNDELEIN LOCATION” for at least one section; footer says certain items are not available at all stores |
| Disclaimers observed | “Not responsible for typographical or printing errors. We reserve the right to limit quantities. Certain items not available at all stores.” Footer also lists both store addresses and store hours |
| Stable product identifiers? | None found in the inspected flyer text (no UPC/SKU/GTIN); this matches prior research |

**Relevance to the household location:** The flyer covers both official stores. Buffalo Grove is in ZIP 60089, which matches the household reference area, but the household must still confirm the selected Garden Fresh location under OD-11/OD-18. The flyer is not uniformly valid for every store; items tagged for Mundelein do not apply to Buffalo Grove.

**Boundary:** No full deal extraction, product matching, price-history build, or model evaluation was performed. This section records only whether extraction appears technically feasible.

---

## 8. Provenance and retention considerations

### Provenance to preserve if this flyer is used in DC4.2

- Official page URL: `https://www.gardenfreshmarket.com/weekly-flyer`
- Direct PDF URL: `https://www.gardenfreshmarket.com/s/Garden_Fresh_177159-pl2n.pdf`
- Final CDN URL observed: `https://static1.squarespace.com/static/5fc93bdf79153464d5072fc4/t/6b348556eec36159d1c81573/1798604118346/Garden_Fresh_177159.pdf`
- Retrieval date/time: 2027-01-02, approximately 02:55 UTC
- Sale dates: 12/30/26–01/05/27
- Format: PDF 1.6, 4 pages
- File size: 10,243,927 bytes
- SHA-256: `35f64987d884cc7ef50a49d24ebd8d85c6d96573df4565f010270a40d78213cc`
- Source identity: Garden Fresh Market, Buffalo Grove and Mundelein, Illinois
- Store conditions: shared flyer with store-specific conditions; Mundelein-only items apply only to that store

### Retention and handling observed

- The temporary PDF and HTML copies were stored only in `/tmp` and deleted after inspection.
- No flyer file, extracted text dump, product list, price list, or derived dataset was committed to Git.
- No historical flyers were retained.

### Owner retention limits that would apply if the flyer is used

- Original flyer files: maximum **7 days**, subject to stricter source or legal limits.
- Extracted retailer data: maximum **30 days**, subject to stricter limits.
- Price observations: maximum **30 days**, subject to stricter limits.
- If the online-ordering Terms of Use are treated as applicable, their copying/retention/aggregation restrictions may be stricter than these limits.
- Shopping state and collection identity are household-created; they do not extend retailer-data retention.

---

## 9. Blockers and unresolved questions

### Material blockers

1. **Terms-of-use scope is unresolved.** The online-ordering Terms prohibit crawlers, robots, extraction tools, copying/downloading, and deal aggregation without express written permission, but they are written for `shop.gardenfreshmarket.com`. The main marketing site has no visible Terms of Use page.
2. **No written permission for automated retrieval or AI extraction.** A single manual download is defensible from the official download invitation, but repeated/automated access, extraction, derived-data retention, and aggregation are not confirmed.
3. **Location confirmation is still open.** Buffalo Grove is the ZIP 60089 location, but household confirmation and location verification remain required. The flyer includes Mundelein-only conditions.
4. **No permission to treat the flyer as production deal data.** Saved snapshots, price history, cross-retailer comparison, and private household display need explicit source authorization or clarified permission under the Grocery Bunny source-authorization rules.

### Technical gaps

- Page-by-page visual inspection was not completed; only text/file-level technical inspection was done.
- Text extraction works, but multi-column item/price/unit pairing is likely fragmented and needs layout-aware or vision-assisted handling.
- No stable product identifiers (UPC/SKU) appear in the flyer, so canonical matching would be weak without additional work.
- Flyer URL changes weekly and the page can lag or cache; discovery must verify both the page and the PDF sale dates.
- Squarespace/provider terms beyond robots and the retailer’s pages were not reviewed.

### Clarification to seek from Garden Fresh

Ask in writing whether Grocery Bunny may, for its private single-household application:

- Manually download and temporarily store one weekly flyer.
- Use automated retrieval or scheduled refresh (if V1 later permits any).
- Use AI-assisted extraction on the flyer with approved free models.
- Store extracted deal data and price observations for up to 30 days (and flyer files up to 7 days).
- Display extracted deals only inside the private household app and compare them across the household’s selected retailers.
- Retain redacted saved snapshots and household shopping state under the Grocery Bunny retention rules.
- Do any of the above if the online-ordering Terms of Use otherwise apply to the flyer content.

---

## 10. Recommendation

**Proceed with limitations.**

DC4.1 established that one real, current Garden Fresh Market flyer is publicly obtainable as a direct PDF through the official website, without login, CAPTCHA, or access-control bypass. It is technically usable for a controlled extraction-feasibility experiment.

Limitations for any next step:

- Use only the single current flyer already identified for this proof of concept.
- Keep retrieval manual/single-file only. Do not build automated retrieval, scheduled refresh, crawling, or bulk collection.
- Do not commit the flyer or extracted retailer content.
- Do not create a production dataset or saved snapshots.
- Keep any temporary copy within the 7-day limit and delete it after the experiment.
- Seek written clarification from Garden Fresh before repeated retrieval, automation, AI extraction at scale, derived-data retention, or cross-retailer deal aggregation.
- If clarification confirms that the online-ordering restrictions apply to the flyer, stop and obtain express written permission before extraction or reuse.

---

## 11. Proposed next DC4 task

**DC4.2 — Single-Flyer Extraction Feasibility Check (Manual-Only Source Basis)**

Use the single Garden Fresh flyer for 12/30/26–01/05/27 in a local, temporary, non-production experiment to check:

1. Whether a layout-aware text or vision approach can pair product names, sale prices, units, and multi-buy conditions from the 4-page PDF.
2. How often item blocks, department headers, disclaimers, and store-specific conditions are confused.
3. Whether the OD-17 basis should remain manual-only or requires written Garden Fresh permission before any repeat.

Do not implement automated retrieval, production storage, or full deal extraction in DC4.2. Carry this DC4.1 permission matrix and unresolved-question list into that task.
