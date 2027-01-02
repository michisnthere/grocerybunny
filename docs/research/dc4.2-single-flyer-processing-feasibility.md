# DC4.2 — Single-Flyer Processing Feasibility & Permission Assessment

**Research date:** 2027-01-02 (UTC)  
**Phase:** DC4 — First Retailer Proof of Concept  
**Mode:** Research and permission assessment only. No flyer was retrieved. No AI extraction was run. No extraction pipeline, application code, schema, migration, dependency, database, or deployment was created or changed.

**Labels used in this report:**

- **Verified:** Observed directly on 2027-01-02 from the cited official page, robots file, terms page, privacy policy, or provider documentation.
- **Carried forward:** Verified in [DC4.1](dc4.1-garden-fresh-source-retrieval.md) and not re-measured here.
- **Interpretation:** A technical, policy, or legal reading that is not a confirmed fact and is not legal advice.
- **Unknown:** Not established by the evidence reviewed.

This is a technical and source-permission assessment, not legal advice. It does not create a licence, a legal opinion, or permission for production use.

---

## 1. Executive summary

The Garden Fresh Market flyer identified in DC4.1 can be used for **one controlled, private-household, non-production extraction experiment**, under a limited-use basis. The flyer does not need a new Garden Fresh contact before that single experiment if the boundaries in section 7 are followed. This is an interpretation of the available evidence, not a guarantee.

The main findings are:

- **The online-ordering Terms of Use probably do not govern the main marketing site or its flyer.** The terms define the “Application” around `shop.gardenfreshmarket.com`, its mobile versions, and “any sites we have now or in the future that reference these Terms of Use.” The main site (`www.gardenfreshmarket.com`) does not link or reference those terms. Its homepage, weekly-flyer page, and sitemap show only a separate Privacy Policy. **Interpretation:** this is a strong textual basis for separation, but a court has not decided the question.
- **If the online-ordering terms did apply, the experiment would violate their copying and extraction rules without written permission.** They prohibit accessing, monitoring, or copying content by automated or manual processes “for any purpose” without express written permission. They contain no private-household exception.
- **The main site invites a download.** The homepage says “Download our weekly flyer” and links the PDF. This supports one manual retrieval and temporary private inspection. It is not a general licence for AI extraction, long-term storage, or production use.
- **Copyright still applies even if the online-ordering terms do not.** A private, noncommercial, one-time research use has a reasonable fair-use position, but the flyer is a complete protected work. Using all four pages and sending content to a third-party model provider are real limitations. Private use alone is not a categorical exception.
- **The free-model route needs privacy controls.** OpenRouter sends inputs to model providers. Some providers may train on inputs unless routing settings exclude them. The experiment should disable training and OpenRouter logging, avoid public file links, and use only `:free` model IDs or the free-only router, with no paid fallback.
- **DC4.1 deleted its temporary flyer copy.** The same flyer must be retrieved once again for DC4.3, from the official page, and only while that exact flyer is still offered. The hash and sale dates must match DC4.1.

**Recommendation:** **Proceed with limitations.** Run DC4.3 only as a single-flyer, private-household research experiment under the boundaries in section 7. Do not treat this assessment as permission for automated retrieval, repeated extraction, bulk collection, production storage, publication, or cross-retailer price comparison.

---

## 2. Intended private-household experiment

### Target flyer and application context

- **Retailer:** Garden Fresh Market, Buffalo Grove and Mundelein, Illinois.
- **Official weekly-flyer page:** [https://www.gardenfreshmarket.com/weekly-flyer](https://www.gardenfreshmarket.com/weekly-flyer)
- **Flyer identified in DC4.1:** the 4-page PDF for sale dates **12/30/26–01/05/27**, size **10,243,927 bytes**, SHA-256 `35f64987d884cc7ef50a49d24ebd8d85c6d96573df4565f010270a40d78213cc`.
- **Source link recorded in DC4.1:** `https://www.gardenfreshmarket.com/s/Garden_Fresh_177159-pl2n.pdf`
- **DC4.1 retrieval result:** the link redirected to Squarespace static storage and returned `application/pdf` without login, CAPTCHA, or bot challenge. The temporary copy was deleted.

Grocery Bunny is a private application for one household. It has one shared household account, no public distribution, no public registration, no public deal pages, and no commercial multi-user service under [OD-16](../architecture/owner-design-decisions.md). The proposed experiment is for research and evaluation only. It is not production shopping data and does not approve any retailer source for V1.

### Activities in scope

1. **One manually initiated retrieval** of the publicly offered flyer from the official main site.
2. **Temporary local storage** of one flyer copy for the experiment.
3. **Text extraction** from the PDF.
4. **AI-assisted extraction** using approved free OpenRouter models.
5. **Comparison** of extracted results with the original flyer.
6. **Temporary storage** of experiment outputs.
7. **Use of the results solely** for private household research and evaluation.

### Activities explicitly outside this assessment

- Automated, scheduled, recurring, or unattended retrieval or refresh.
- Bulk flyer collection or historical flyer collection.
- Production deal aggregation, production catalogs, price history, or saved snapshots.
- Cross-retailer price comparison or cross-retailer aggregation.
- Long-term storage, public display, redistribution, publication, or sharing of extracted content.
- Any paid inference, paid fallback, or paid model add-on.
- Any access-control bypass or retrieval from a non-official mirror.

These exclusions are separate from the in-scope activities. Permission or a defensible basis for one activity does not automatically extend to another.

---

## 3. Applicable source terms and restrictions

| Source | What was verified | Effect on the proposed experiment |
| --- | --- | --- |
| [Official weekly-flyer page](https://www.gardenfreshmarket.com/weekly-flyer) | Public page with a direct PDF link and sale-date text. No login or access challenge in DC4.1. | Supports public availability and manual access. Public availability is not a content licence. |
| [Official homepage](https://www.gardenfreshmarket.com/) | Says “Download our weekly flyer.” and links the current PDF and flyer page. | Supports one manual download for private inspection. Does not expressly authorize AI extraction, retention, or reuse. |
| [Main-site Privacy Policy](https://www.gardenfreshmarket.com/privacy-policy) | Effective June 2026. Covers website data, cookies, analytics, third-party providers, and contact data. Section 4 says online ordering may be provided through third-party platforms subject to those platforms’ privacy policies and terms of service. | Contains no flyer-content licence or extraction rule. Its separate online-ordering reference supports treating the two sites separately. |
| [Main-site robots.txt](https://www.gardenfreshmarket.com/robots.txt) | Squarespace robots file. It does not disallow `/weekly-flyer` or `/s/`. It disallows paths such as `/config`, `/search`, `/api/`, and `/static/`. | Robots rules are crawl instructions, not a content licence. The allowed path does not authorize extraction or reuse. |
| [Main-site sitemap](https://www.gardenfreshmarket.com/sitemap.xml) and visible footer links | The only legal or policy page linked from the homepage and weekly-flyer page is `/privacy-policy`; no main-site Terms of Use link was found. The sitemap lists the Privacy Policy, not a Terms page. | Supports the finding that the main marketing site has no separate published Terms of Use. |
| [Online-ordering Terms of Use](https://shop.gardenfreshmarket.com/terms-and-conditions) | Last updated October 9, 2015. Governs the ordering “Application” and contains broad anti-crawler, anti-extraction, anti-copying, and anti-aggregation restrictions. | Scope over the main-site flyer is unresolved. If they apply, they prohibit even private manual copying or extraction “for any purpose” without express written permission. |
| [OpenRouter FAQ](https://openrouter.ai/docs/faq), [Data Collection](https://openrouter.ai/docs/guides/privacy/data-collection), [Provider Logging](https://openrouter.ai/docs/guides/privacy/provider-logging), [Free Variant](https://openrouter.ai/docs/guides/routing/model-variants/free), and [Limits](https://openrouter.ai/docs/api_reference/limits) | OpenRouter passes prompts to model providers. Account settings control training and logging. Free models have rate limits. Paid fallback is possible unless restricted. | These are service-provider conditions, not Garden Fresh permission. They materially shape how the AI activity must be limited. |

**Carried forward source facts:** No separate flyer-viewer provider or access gate was found. Third-party flyer sites are not used as the official source. Squarespace/Fastly serves the PDF. No separate permission from Squarespace was identified, and no separate flyer-content terms were found in the official path.

---

## 4. Analysis of the online-ordering terms scope

### Exact scope language

The online-ordering Terms of Use state that Garden Fresh Market:

> “owns and operates the website, https://shop.gardenfreshmarket.com, the mobile web, the mobile app and the touch versions and any sites we have now or in the future that reference these Terms of Use (collectively, ‘Application’).”

They also say the Application “is a platform through which Registered Users order groceries and have them delivered to a specified location.” A user agrees to the terms “by using the Application.” The terms incorporate a separate Privacy Statement at `shop.gardenfreshmarket.com/privacy-policy`.

### Why the terms probably do not govern the main-site flyer

**Interpretation based on verified text:**

1. **The main marketing site is not listed.** `www.gardenfreshmarket.com` is a separate Squarespace site from `shop.gardenfreshmarket.com`. It is not the ordering website, mobile web, mobile app, or touch version described in the definition.
2. **The main site does not reference the terms.** The homepage and weekly-flyer page link only the main-site Privacy Policy and the online-ordering home page. The sitemap lists the Privacy Policy, not a terms page. Linking to the ordering site is not the same as referencing its Terms of Use.
3. **The defined catch-all is directional.** The definition covers sites that “reference these Terms of Use.” It does not say all Garden Fresh websites, all marketing material, or all files hosted by the company. The main site makes no such reference.
4. **The subject matter is different.** The terms describe an ordering platform and registered-user ordering accounts. The flyer is a marketing PDF on the main site, not ordering content or an account service.
5. **The privacy documents are separate.** The main site has its own Privacy Policy effective June 2026. That policy says online ordering may be provided through third-party platforms and that those platforms’ policies apply. The ordering terms incorporate a different Privacy Statement at the shop subdomain.

**Counterpoints that keep this uncertain:** Both sites use the same Garden Fresh brand and operator, and the main site promotes online ordering through the shop subdomain. A court could consider the sites operationally connected. The terms were written in 2015 and may not reflect the current main-site structure. This review found no court decision or Garden Fresh statement that resolves the scope.

### What the restrictions cover if they apply

The online-ordering terms contain these relevant restrictions:

- “Using” includes access by “crawlers, robots, data mining or extraction tools or any other functionality.”
- Users agree not to attempt to use the Application with “crawlers, robots, data mining or extraction tools or any other functionality.”
- Prohibited conduct includes accessing, monitoring, or copying content from the Application using any “robot,” “spider,” “scraper,” “other automated means or any manual process for any purpose” without express written permission.
- Prohibited conduct includes collecting or aggregating current or previously offered deals or content, including aggregating deals from the Application with material from other sites or on a secondary site.
- The copyright section restricts reproducing, distributing, creating derivative works from, publicly displaying, licensing, selling, or re-selling content obtained from the Application without express permission.
- The copyright section also says no downloading, copying, redistribution, retransmission, publication, or commercial exploitation is permitted without express permission, “except as otherwise expressly stated under copyright law.”

**Interpretation:** These terms do not address private, household-initiated experimentation as an allowed exception. The phrase “any manual process for any purpose” is broad and would reach manual extraction, not just automated scraping. The terms also do not use the words “AI” or “machine learning,” but “extraction tools or any other functionality” and “other automated means” are broad enough to cover model-assisted extraction. The copyright clause preserves copyright-law exceptions in one sentence, but the separate conduct clause would still create a contractual problem. If the terms apply, express written permission would be needed before this experiment.

### Other source restrictions

- **Main-site absence of terms:** No main-site Terms of Use was found. Silence is not permission; it means no contractual content restriction was identified on that site.
- **Main-site Privacy Policy:** It does not grant or restrict flyer-content reuse. It governs personal-information practices.
- **robots.txt:** It does not block the flyer path. It is not a licence.
- **Flyer accuracy disclaimers:** DC4.1 found ordinary promotional disclaimers about errors, quantity limits, and store availability. These are not reuse permissions. They matter for later deal validation, not for the source-permission question.
- **OpenRouter and model providers:** These are separate services. Their data-handling terms and privacy settings apply to the AI activity and are addressed in section 7. They do not grant Garden Fresh content rights.

---

## 5. Activity-by-activity permission assessment

The classifications below are limited to the **one-time private-household research experiment**. They are not production approvals.

| # | Activity | Evidence and reasoning | Classification | Conditions |
| --- | --- | --- | --- | --- |
| 1 | **One manually initiated retrieval** of the publicly offered flyer | Main-site homepage says “Download our weekly flyer” and links the PDF. Main-site page has no login or challenge in DC4.1. Main site has no Terms of Use link. | **Allowed on the main-site basis** | One retrieval only from the official weekly-flyer page. Follow the official link. Do not use a mirror, cache, or direct CDN URL. Verify the same flyer and hash. |
| 2 | **Temporary local storage of one flyer** | A local copy is needed to inspect and process the PDF. Main site invites download. Copy must remain private and temporary. | **Limited temporary basis** | One copy in a local temporary directory outside Git. No database, cloud sync, public link, or sharing. Delete after comparison, within 7 days maximum. |
| 3 | **Text extraction from the PDF** | Main site is silent. The flyer has an extractable text layer (DC4.1). Extracting all four pages reproduces the whole work in another form. Private research supports a fair-use position, but no express licence exists. | **Conditional; not expressly licensed** | Local extraction only. No production pipeline. Keep extracted text temporary and private. Delete with the PDF. |
| 4 | **AI-assisted extraction using free OpenRouter models** | Main site is silent. AI processing sends flyer content to third-party model providers. It may create prompts, copies, and output that reproduce flyer content. Private, noncommercial research supports fair use, but the whole-work input and external processing are risk factors. | **Conditional; most sensitive activity** | Use only approved free models through OpenRouter with no paid fallback. Disable provider training for free models and OpenRouter logging. Send the minimum content needed. Use local file data, not a public URL. Delete inputs and outputs after comparison. |
| 5 | **Comparing extracted results against the original flyer** | This is private validation of extraction accuracy against a lawfully accessed copy. It does not add distribution or production use. | **Conditional; part of the research use** | Comparison stays inside the private household environment. No public display. Record only aggregate accuracy notes or short internal findings, not a reusable deal dataset. |
| 6 | **Temporary storage of experiment outputs** | Outputs may contain retailer product names, prices, and conditions. Main site is silent. They are extracted retailer data and possible derivative content. | **Conditional; temporary only** | Store only in the local temporary workspace. No production database, saved snapshot, or Git commit. Delete after comparison; maximum 7 days for this experiment. |
| 7 | **Use of results solely for private household research and evaluation** | Noncommercial, private, one-time evaluation is the strongest basis for the limited experiment. It does not replace the flyer or the retailer’s service, and it does not distribute content. | **Conditional; permitted scope** | Results may inform a DC4.3 feasibility report only. They may not become production deals, price history, product catalog records, or shopping recommendations. |

### Activities outside the permitted scope

| Activity | Classification | Reason |
| --- | --- | --- |
| Automated or recurring retrieval | **Not authorized; prohibited for this experiment** | Shop terms prohibit automated access and extraction if they apply. OD-17 forbids unattended recurring crawling or scheduled scraping in V1. One manual retrieval does not establish a basis for repeat collection. |
| Bulk flyer collection | **Not authorized** | Not needed for the experiment, not covered by the single-flyer basis, and conflicts with the owner’s no-bulk-collection constraint. |
| Production deal aggregation | **Not authorized** | No source permission for production use. Would move from private research to a retailer-derived application catalog. |
| Cross-retailer price comparison | **Not authorized** | Explicitly outside the experiment. Also raises the shop terms’ aggregation concern if those terms apply. |
| Long-term storage or publication | **Not authorized** | Exceeds the owner retention limits and the limited-use basis. Public sharing would remove the private research character. |
| Paid models or paid fallback | **Prohibited by owner decision** | OD-08 requires free models only and no paid fallback. |

---

## 6. Private-use and limited-experiment assessment

### Does a private-use exception apply?

No general private-use or household exception was found in the Garden Fresh terms or in U.S. copyright law. The analysis therefore separates two questions:

1. **Contract:** Do the shop Terms of Use apply to the main-site flyer? Based on the text, probably not, because the main site is outside the defined Application and does not reference those terms.
2. **Copyright:** Even without an applicable contract, the flyer is likely protected by copyright. A one-time private experiment may be defensible as fair use, but fair use is decided case by case.

The U.S. Copyright Office states that fair use is determined under four factors and that no fixed percentage or amount guarantees fair use. It also states that courts evaluate each case on its facts. The statutory text lists “research” as an example of a possible fair-use purpose, but it does not make all research uses fair. See [17 U.S.C. § 107](https://www.copyright.gov/title17/92chap1.html#107) and the Copyright Office’s [More Information on Fair Use](https://www.copyright.gov/fair-use/more-info.html).

### Four-factor assessment for the proposed experiment

**Interpretation, not a legal opinion:**

| Factor | Application to the experiment | Effect |
| --- | --- | --- |
| **Purpose and character** | Private, noncommercial, one-time research and feasibility evaluation for one household. No sale, advertising, public distribution, or public deal page. The extraction is for testing, not for reproducing the flyer as a substitute. It is arguably a different purpose from the retailer’s promotional display, but it uses the whole flyer and is not clearly transformative. | **Favors limited use**, but not dispositive. Noncommercial research is not automatically fair. |
| **Nature of the work** | A publicly distributed grocery flyer with factual price and product information, advertising text, photographs, and creative layout. Factual and promotional material receives thinner protection than a novel or film, but the selection, arrangement, and images may still be protected. | **Mixed; modestly favors limited use** because the work is factual and public. |
| **Amount and substantiality** | Processing all 4 pages uses the whole flyer, including the creative arrangement and images. A complete-document extraction test may need all pages, and the target facts are spread throughout, but the amount is still substantial. | **Weighs against the experiment.** This is the main copyright weakness. |
| **Market effect** | One private copy, one experiment, no public output, no commercial substitute, no reusable production dataset, and no aggregation. No present market harm is shown. The analysis would change if results were retained, published, automated, sold, or used to build a competing deal service. | **Favors limited use** on the stated facts. |
| **Third-party model processing** | Sending content to OpenRouter and a model provider creates copies outside the household. The risk is lower when training and logging are disabled and only the minimum needed content is sent. It is higher if a provider trains on the input or retains it under an unknown policy. | **Neutral to negative unless controlled.** Provider settings are a condition of the limited basis. |

### Distinguishing viewing, extracting, and retaining

- **Viewing and downloading:** The main site publicly offers the PDF and says “Download our weekly flyer.” A single manual download for private inspection has the strongest basis.
- **Extracting:** Text extraction and AI processing go beyond viewing. They have no express main-site licence. They rely on a limited fair-use interpretation and careful handling.
- **Retaining and reusing:** Retaining a structured dataset, building price history, or using extracted content in the production app goes beyond the experiment. The stronger the retention, reuse, or distribution, the weaker the private research basis.

### Conclusion for the limited-use question

**Interpretation:** The one-time experiment can proceed without contacting Garden Fresh because the shop Terms of Use probably do not apply to the main-site flyer, the main site invites a download, and the use is private, noncommercial, single-flyer, temporary, and non-production. That is a reasoned good-faith position, **not a guarantee**.

The conclusion depends on all of these facts staying true. If the main site starts referencing the shop terms, if Garden Fresh objects, if the experiment needs multiple flyers or providers with training, or if the results move into production, the basis weakens or disappears. Those changes require a new assessment or written clarification before continuing.

---

## 7. DC4.3 experiment boundaries

These boundaries apply only to a single flyer-processing feasibility experiment. They do not approve any production integration or retailer onboarding.

### Permitted retrieval method

- Use the official weekly-flyer page: [https://www.gardenfreshmarket.com/weekly-flyer](https://www.gardenfreshmarket.com/weekly-flyer).
- Confirm that the page and the PDF both show sale dates **12/30/26–01/05/27** and that the PDF is still the flyer identified in DC4.1.
- Use one manual click or one direct GET of the PDF link shown on the official page. Follow the normal redirect to Squarespace static storage.
- Accept only a PDF response from the official link path. Do not use search caches, archived pages, third-party flyer sites, or the Squarespace CDN URL directly.
- Verify the SHA-256 hash against `35f64987d884cc7ef50a49d24ebd8d85c6d96573df4565f010270a40d78213cc`. If it does not match, stop and record the mismatch.
- No retries to test availability, no parallel downloads, no automated fetcher, and no bypass of any access control.

### Whether the existing flyer must be retrieved again

**Yes.** DC4.1 deleted its temporary copy. DC4.3 needs the original PDF for text extraction and visual comparison. One retrieval of the same flyer is permitted under these boundaries.

Run DC4.3 only while the official weekly-flyer page still offers the exact flyer. If the weekly page has moved to a newer flyer, do not substitute it or pull the old file from an archive. Stop and record that the target flyer is no longer publicly offered through the reviewed path.

### Permitted extraction methods

- Local text extraction from the PDF, using a local tool or one-off script. The PDF has a text layer, so OCR is not required for every field.
- Local rendering of flyer pages to images for visual comparison and, if needed, vision-model input.
- One-off, operator-initiated AI requests to approved free OpenRouter models, using the minimum text or page image needed for the extraction test.
- Send flyer content to OpenRouter as a local file or inline data payload. Do not publish it at a public URL and pass that URL to a model.
- No OpenRouter hosted PDF parsing add-on, web search, or other paid add-on. Do not send prompts to any other model provider or external service.
- No production extraction pipeline, adapter, database write, or reusable deal ingestion job.

### Free OpenRouter model constraints

- Use only models that are explicitly approved under the owner’s free-model allowlist. The final allowlist is still an owner decision under [OD-08](../architecture/owner-design-decisions.md). This document does not approve a model.
- Use a model ID ending in `:free`, or use `openrouter/free` alone. In any fallback list, list only `:free` models. Never include a paid model ID.
- Never enable paid fallback. Do not purchase credits or paid add-ons to complete the experiment. Stop on a paid-only route, a `402`, `403`, or `429` response, or any request that would incur a charge. Do not create extra accounts or keys to evade limits.
- Respect OpenRouter free-model limits: **20 requests per minute**; **50 requests per day** for accounts with fewer than 10 all-time credits, or **1,000 requests per day** with at least 10 all-time credits. Failed attempts can consume quota. Stop or wait when limited.
- In OpenRouter privacy settings, turn off routing to providers that may train on inputs for free models. Turn off OpenRouter prompt/completion logging and OpenRouter use of inputs/outputs. Prefer Zero Data Retention routing where the selected free model offers it. Do not use a free endpoint whose training status is unknown.
- If no approved free endpoint meets these privacy conditions, stop. Do not relax the no-training rule to finish the experiment.
- Keep prompts free of personal information. The flyer is public marketing material, not household personal data.
- Record the model ID, provider if available, prompt version, request time, token/usage totals, and whether any fallback occurred. Do not store full retailer inputs in a permanent log.

### Temporary artifact handling

- Store the PDF, extracted text, page renders, prompts containing flyer content, raw model responses, and candidate records only in a local temporary directory outside the repository.
- Do not put flyer content in Git, application storage, a database, a saved collection, a public bucket, a shared drive, or a public URL.
- Limit access to the experiment operator in the private household.
- Do not include flyer images or extracted deal tables in the DC4.3 report.

### Data retention and deletion

- **Original flyer PDF:** delete immediately after the comparison is complete. Maximum **7 days** under OD-20; the experiment should use a shorter period.
- **Text dumps, page renders, prompts with flyer content, raw model outputs, candidate records:** delete at the end of the experiment, with a maximum of **7 days** after retrieval. This is stricter than the 30-day extracted-data limit and is chosen because DC4.3 is a one-time experiment.
- **Price observations:** do not create a price-history store. Any temporary price fields must be deleted with the other candidate outputs within 7 days.
- **Retained evaluation outputs:** only aggregate findings and provenance metadata, described below, may remain after deletion. They must not contain product names, prices, flyer images, raw extracted text, or a table that can reconstruct the flyer.
- **Deletion check:** record the deletion time and list of deleted artifact types. Do not keep a backup copy of the flyer or extracted dataset.

### Outputs that may be retained for evaluation

The DC4.3 report may retain:

- Source page URL, PDF URL, retrieval time, HTTP result, file size, page count, and SHA-256.
- Sale-date check and confirmation that the hash matches DC4.1.
- Model ID, provider route, prompt version, free/paid status, fallback status, and request counts.
- Aggregate accuracy measures by field type (for example, whether item names, prices, units, multi-buy conditions, store conditions, and disclaimers were captured).
- Counts of missing fields, malformed units, duplicate items, confused headings, and store-condition errors.
- General observations about layout difficulty and failure modes that do not reproduce retailer content.
- Permission-decision references and minimal audit data under OD-14.

The report must not retain flyer products, prices, images, raw text, or a candidate deal list. If a short example is needed to explain a failure, keep it out of Git and delete it within the same 7-day limit.

### Explicitly prohibited activities

- Automated, scheduled, recurring, or unattended retrieval; repeated refreshes; availability probing.
- Bulk, historical, or multi-retailer flyer collection; using another Garden Fresh flyer.
- Direct CDN access, archived copies, third-party flyer mirrors, or access-control bypass.
- Public redistribution, publication, public deal pages, or sharing extracted content outside the household.
- Production catalog population, production deal display, saved deal snapshots, price history, or cross-retailer comparison.
- Using AI output as an approved or published deal. AI may extract and flag inconsistencies only; validation against the original flyer remains required under OD-07.
- Paid inference, paid fallback, paid add-ons, or buying credits for the experiment.
- Provider training or OpenRouter prompt logging; public URLs containing the flyer; sending flyer content to other external services.
- Long-term storage or committing flyer/extracted content.
- Contacting Garden Fresh without explicit owner approval.

### Stop conditions

Stop the experiment and record the reason if any of these occurs:

- The official page no longer offers the exact flyer, or the hash/date check does not match DC4.1.
- The source presents a login, CAPTCHA, paywall, or other access condition.
- No approved free model meets the no-training requirement, or the only available route is paid.
- The experiment needs more than one flyer, repeated retrieval, or longer retention.
- The output would be used in production, shared publicly, or combined with another retailer.
- Garden Fresh states a restriction or objection.

If a stop condition occurs, the smallest unblock step is to ask Garden Fresh in writing whether the main-site flyer is outside the shop Terms of Use and whether the specific activity is acceptable. Do not send that request without owner review and approval.

---

## 8. Remaining uncertainties

1. **Binding scope of the online-ordering Terms of Use.** The text and site structure strongly support that they do not govern the main-site flyer, but no court or Garden Fresh statement confirms this. If they apply, the experiment would need express written permission because the terms contain no private-use exception.
2. **Fair-use outcome.** Private, noncommercial research supports the limited-use position, but fair use is fact-specific. Using the whole 4-page flyer and sending content to third-party models are the main weaknesses. This report is not legal advice and provides no guarantee.
3. **OpenRouter and model-provider policies.** Free endpoints can change, be rate-limited, or have different retention/training policies. The experiment must re-check the selected model and provider settings at run time. The owner’s final free-model allowlist is still unresolved.
4. **Flyer availability.** The 12/30/26–01/05/27 flyer may stop being offered after its sale window. The page can also return cached content. DC4.3 must verify the live page and the PDF’s own dates and hash.
5. **Household location confirmation.** Buffalo Grove is the ZIP 60089 candidate, but the household must still confirm its Garden Fresh location under OD-11 and OD-18. The flyer includes Mundelein-only conditions. DC4.3 may examine those conditions for extraction accuracy, but it must not treat them as universal or use them for retailer-specific generation.
6. **No permission for production or repeat use.** Nothing in this report authorizes automated retrieval, recurring extraction, retained extracted data beyond the DC4.3 experiment, production display, saved snapshots, or cross-retailer comparison. Those activities remain unresolved and require a new assessment or written clarification.

### Clarification that would be needed before broader use

If Grocery Bunny later wants repeat retrieval, automation, production storage, saved snapshots, public display, or cross-retailer comparison, ask Garden Fresh in writing whether:

- The separate main-site flyer is outside the online-ordering Terms of Use.
- AI-assisted extraction using free OpenRouter models is acceptable for private household use.
- The proposed retention periods (flyer up to 7 days; extracted data and price observations up to 30 days) are acceptable.
- Extracted deals may be displayed only inside the private household app and compared with other selected retailers.
- Any source-specific deletion, attribution, or accuracy requirements apply.

This clarification is **not required before the single DC4.3 experiment** under the limited-use basis in this document.

---

## 9. Recommendation

**Proceed with limitations.**

DC4.3 may proceed without contacting Garden Fresh as a single, private-household, noncommercial extraction-feasibility experiment. The evidence supports this as a good-faith limited use: the ordering terms probably do not govern the main-site flyer, the main site invites download, the experiment is one-time and non-production, and no public redistribution occurs.

The limits are mandatory:

- One manually retrieved copy of the same flyer identified in DC4.1.
- No automated retrieval, bulk collection, or historical flyer use.
- Local extraction only; approved free OpenRouter models only; no paid fallback or paid add-ons.
- No provider training, no OpenRouter logging, and no public flyer URL. Stop if no compliant free model is available.
- Private temporary storage only; delete raw artifacts within 7 days and do not commit retailer content.
- Retain only aggregate evaluation findings and provenance metadata.
- No production deals, price history, cross-retailer comparison, saved snapshots, or publication.
- Stop and seek written clarification if the source or scope changes.

This recommendation applies only to DC4.3. It does not establish Garden Fresh as an authorized production source for V1.
