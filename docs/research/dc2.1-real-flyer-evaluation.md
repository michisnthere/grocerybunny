# DC2.1 Real Flyer Extraction Evaluation

**Evaluation date:** 2027-01-01  
**Status:** **BLOCKED — no real flyer fixtures and no raw model outputs exist.**  
**Scope:** Evaluation of `particle-ai/particle-1:free` and `google/gemma-4-26b-a4b-it:free` on real retailer flyer pages for DC2.1. The test-only extraction harness is prepared at `docs/research/dc2.1-extraction-eval/`.

**Labels:**

- **Verified** — observed directly in the repository, retrieval manifest, or command output on 2027-01-01.
- **Existing evidence** — recorded from the earlier DC2 synthetic flyer test or supplier documentation; not a real flyer result.
- **Not evaluated / blocked** — no evidence exists to score.
- **Risk / untested** — a known evaluation concern that this round could not measure.

This document is not legal advice. No retailer site was scraped, no application code or database was changed, and nothing was deployed, committed, or pushed.

---

## 1. Summary and outcome

**No real flyer evaluation was possible in this round.**

| Item | Result |
| --- | --- |
| Real flyer fixtures tested | **0** |
| Raw model JSON outputs available and inspected | **0** |
| Retailers qualified for automated testing in DC2.1.1 | **0** |
| Retrieval manifest outcome | 4 blocked, 0 approved, 0 retrieved, 0 failed, 0 fixtures |
| `OPENROUTER_API_KEY` in agent environment | **MISSING** |
| Model scores on real flyer pages | **Not scored — no raw outputs** |

The retrieval harness ran in the sandbox and wrote `manifest.json` with all four sources blocked. It made no network requests to retailer sites. The extraction harness dry-run reported 0 flyers, 0 pages, and 4 blocked sources. It sent no model requests. There is no `docs/research/dc2.1-extraction-eval/results/` directory because no live run occurred.

**Important distinction:** The earlier DC2 synthetic flyer test did produce two PASS results on one fictional 1200 × 1600 flyer. That is **not** a real flyer evaluation. It does not measure real small print, mixed columns, membership pricing, multi-buy fine print, photos, or scan noise. The synthetic results are retained in `docs/research/dc2-free-vision-model-feasibility.md` and are not counted here.

---

## 2. Which retailers qualified for testing, and why

No retailer qualified for automated retrieval testing under DC2.1.1.

| Retailer | DC2.1.1 classification | Qualified for DC2.1 testing? | Reason |
| --- | --- | --- | --- |
| Mariano's | Require permission | **No** | Weekly ad page failed during audit; terms prohibit bots, crawlers, scrapers, and data mining and allow personal, non-commercial use only. Written Kroger permission or partner agreement required. |
| Garden Fresh Market | Require permission | **No** | Current flyer is a direct 4-page PDF and is publicly retrievable, but online terms prohibit crawlers, robots, data mining, extraction, and deal aggregation, and their scope over the main-site flyer page is unclear. Written permission required. |
| Jewel-Osco | Require permission | **No** | Interactive browser weekly ad; current dates and PDF unverified. Albertsons terms prohibit data extraction, scraping, mining, automated systems, and commercial use without prior written approval. |
| Sam's Club | Excluded | **No** | Direct request hit an `/are-you-human` bot check. Instant Savings is an HTML member listing, not one public flyer file. Active membership is required, and terms prohibit robots, spiders, agents, and data mining and allow personal, non-commercial use only. |

Because zero sources qualified, the instruction to use "multiple flyers/pages from eligible sources rather than violating access restrictions" also yields zero pages. No exception was taken to scrape a blocked source.

### Does Sam's Club qualify as a fourth source?

**No.** The Instant Savings Book is not a suitable fourth flyer source:

- The requested page is a filterable HTML product listing ("Instant Savings Staging (3+)"), not a single flyer PDF or page-flipping book.
- Direct access returned a 307 redirect to `/are-you-human` — an access-control challenge that was not bypassed.
- Instant Savings offers are member-loaded and require active membership; listing content showed "Members-only price" and an offer ending Dec 27 on Jan 1.
- Sam's Club terms prohibit robots, spiders, agents, and data mining for navigation/search and limit content use to personal, non-commercial shopping.
- A complete book file, a book-wide date range, and non-member retrieval were not verified.

Sam's Club remains **excluded**. Revisit only with a written Sam's Club/Walmart partnership or licensed data feed. It cannot be counted as the fourth retailer for DC2.1.

---

## 3. Retrieval methods tried, exact fixtures, and raw output locations

### What worked

| Method | Result |
| --- | --- |
| DC2.1.1 manual audit fetch of Garden Fresh weekly flyer page and current PDF | **Worked for format inspection only.** The public page linked `/s/Garden_Fresh_177159-pl2n.pdf` (4 pages, 12/30/26–01/05/27). It was not saved as a fixture and not used for extraction because no permission exists. |
| DC2.1 retrieval harness default run (`node retrieve.mjs`) | **Worked as designed.** Wrote `docs/research/dc2.1-retrieval-harness/manifest.json` with 4 blocked sources and 0 fixtures. No retailer request sent. |
| DC2.1 retrieval harness local self-test (`node retrieve.mjs --self-test`) | **Passed.** Local `127.0.0.1` test verified HTML link discovery, 2-page PDF page refs, 2 images, metadata, unrelated-asset exclusion, and HTTP 404 failure reporting. This tests harness behavior, not a retailer flyer. |
| DC2.1 extraction harness dry-run (`node evaluate.mjs --dry-run`) | **Ran with no key and no model call.** Reports 0 flyers, 0 pages, 4 blocked sources, zero-price check PASS for both models, and `OPENROUTER_API_KEY: MISSING`. |

### Exact real fixtures tested

**None.** The retrieval `fixtures/` directory does not exist. No Mariano's, Garden Fresh, Jewel-Osco, or Sam's Club page was sent to either model.

Existing local assets for reference only, not part of this evaluation:

- `docs/research/dc2-test-kit/flyer-test.png` and `flyer-test.pdf` — synthetic fictional flyer used in DC2.
- `/tmp/gf-current.pdf` — temporary audit copy of the unapproved Garden Fresh PDF; not a fixture and not sent to any model.

### Raw output locations

| Path | Status |
| --- | --- |
| `docs/research/dc2.1-retrieval-harness/manifest.json` | Exists. Records 4 blocked sources, 0 fixtures. |
| `docs/research/dc2.1-retrieval-harness/fixtures/` | Does not exist; no retrieved real flyers. |
| `docs/research/dc2.1-extraction-eval/results/` | Does not exist; no live extraction run. Expected raw output pattern when unblocked: `results/<run-timestamp>/<source-id>/<page-ref>/<model>.json` plus `run-meta.json`. |

**Blocker:** `OPENROUTER_API_KEY` is missing in the agent command environment. Even with a key, the extraction harness would stop because there are no real fixtures.

---

## 4. Scores by required category

No score is assigned. Scoring without raw outputs would be fabrication. Every category is **Not evaluated / blocked**.

| Score category | Result | Evidence needed |
| --- | --- | --- |
| Product identification accuracy | **Not scored** | Real page plus raw model JSON per page, checked against visible items |
| Brand and package-size accuracy | **Not scored** | Real page plus hand-checked item fields |
| Sale-price accuracy | **Not scored** | Real page plus raw sale prices, including per-pound and multi-buy offers |
| Regular-price accuracy | **Not scored** | Real page confirming which items print a regular/original/was price |
| Promotion-condition accuracy | **Not scored** | Real page small print checked against conditions/quantity/membership fields |
| Date accuracy | **Not scored** | Real page printed dates checked against flyer and item dates |
| Completeness | **Not scored** | Count of visible promoted items versus returned deals |
| Unsupported or hallucinated fields | **Not scored** | Raw JSON checked against the page for invented values |
| JSON validity | **Not scored** | Raw model text checked for strict JSON and schema validation |
| Retrieval completeness | **0 real flyers retrieved; blocked** | Retrieval manifest and fixture files |

---

## 5. Comparison by retailer and model

No real outputs exist for either model for any retailer.

| Retailer | `particle-ai/particle-1:free` | `google/gemma-4-26b-a4b-it:free` |
| --- | --- | --- |
| Mariano's | No output — blocked (permission) | No output — blocked (permission) |
| Garden Fresh Market | No output — blocked (permission) | No output — blocked (permission) |
| Jewel-Osco | No output — blocked (permission) | No output — blocked (permission) |
| Sam's Club | Not eligible — excluded | Not eligible — excluded |

**Existing synthetic DC2 data (not real flyers):** both models scored PASS on the fictional six-item flyer: 6/6 items, 6/6 on every checked field, reported cost `$0`, with Particle-1 at 27,832 ms and 3,639 tokens and Gemma 4 26B at 17,876 ms and 1,358 tokens. That evidence comes from the owner's local run; the raw files are on the owner's machine and are not in the repository. It must not be presented as a real retailer result.

---

## 6. Failure patterns

**No real failure patterns can be reported because no real outputs exist.** The following are untested risks from the flyer formats and from the limits of the earlier synthetic test. They are not findings.

| Risk area | Why it matters | Current evidence |
| --- | --- | --- |
| Small print | Regular prices, limits, membership rules, and exclusions are often in tiny text. Missing them can turn a conditional price into false savings. | Untested on real flyers. The synthetic flyer had clean, large text. |
| Multiple columns | Dense flyer grids can mix adjacent items, prices, and conditions between columns. | Untested. The synthetic flyer had six separated cards in two clean columns. |
| Membership pricing | A price may require a loyalty card, digital coupon, club membership, or account. Showing it as a universal price is misleading. | Untested on real flyers. Garden Fresh's inspected page showed no membership design; Sam's listing showed member-only prices but is excluded. |
| Multi-buy conditions | Offers such as "4 for $5" or BOGO need the quantity and unit rule preserved. A per-unit price can be wrong if the condition is dropped. | Untested on real flyers. The synthetic flyer included one "4 for $5" and one "limit 2" item. |
| Image quality | Photos, busy backgrounds, low resolution, rotation, and scan noise can reduce reading accuracy. | Untested. The synthetic flyer was a clean generated PNG. |
| Regular-price ambiguity | "Was" or "regular" price may be absent, old, or presented as a comparison. The model must not invent one. | Untested on real flyers. Three synthetic items had no regular price and both models kept them null. |
| Page structure | Some weekly ads are JavaScript viewers, not static pages or PDFs. | Mariano's, Jewel-Osco, and Sam's Club formats were not retrievable as stable files in the audit. |

If real fixtures are later retrieved, the evaluation must check these patterns directly on the raw outputs and pages, not just rely on JSON schema validity. A syntactically valid JSON object can still contain an invented regular price, misplaced condition, or wrong item association.

---

## 7. Cost-verification limitations

No DC2.1 model calls were made, so there is no new cost data for this round.

From the earlier synthetic DC2 run:

- Both successful calls reported `usage.cost = 0` for Particle-1 and Gemma 4 26B.
- The independent generation-record lookup (`GET /api/v1/generation`) returned **HTTP 404** for both calls.
- Therefore `$0` cost verification was **single-source** (response usage cost only), not independently confirmed.

The evaluation harness keeps the same safeguards: fixed free model IDs, public zero-price preflight, `provider.allow_fallbacks = false`, model-match check, `usage.cost` plus generation-record lookup, and a stop rule when cost is above `$0` or cannot be verified as `$0`. If the independent lookup fails again, the harness will stop unless `usage.cost` reports numeric `$0`; even then, the owner should check the OpenRouter activity page after the run.

---

## 8. Recommended primary model and fallback

**No real-flyer evidence exists to change or confirm a production choice. More real flyer testing is necessary.**

Provisional order, based only on the earlier synthetic DC2 test and price/availability checks:

| Role | Model | Basis |
| --- | --- | --- |
| **Provisional primary** | `particle-ai/particle-1:free` | Passed synthetic flyer 6/6 on every field, reported `$0`; free route healthy; privacy weak (`training=true`, `retainsPrompts=true` on the free route). |
| **Provisional fallback** | `google/gemma-4-26b-a4b-it:free` | Passed synthetic flyer 6/6 on every field, reported `$0`; faster (17,876 ms) and fewer tokens (1,358); free route shows no training but 55-day prompt retention. |

**Conclusion for DC2.1:** neither model has a real flyer score. Do not choose a production primary model from synthetic data alone. Keep both models in the next test round, and decide only after scoring on 3–5 permitted real flyers.

---

## 9. Remaining legal, technical, and quality blockers

### Legal / permission blockers

1. No updated retailer has given written permission for automated flyer retrieval, temporary storage, page rendering/vision processing, storage of extracted deals, or commercial display.
2. Mariano's and Jewel-Osco terms prohibit automated collection and commercial use without written approval.
3. Garden Fresh's current PDF is publicly reachable, but its terms restrict crawlers/data extraction and scope over the main flyer page is unclear. Public reachability is not permission.
4. Sam's Club is excluded and membership-gated; terms restrict robots, data mining, and commercial use.
5. Sending a real flyer page to the free OpenRouter route has an extra privacy question: the free route's data policy differs from paid routes and may train on or retain content. Permission records should cover third-party model processing.

### Technical blockers

1. **No retrieved real fixtures exist.** The retrieval manifest has 0 fixtures and the `fixtures/` folder does not exist.
2. **No API key in the agent environment.** Live model calls cannot run here. The owner must run them locally or fix secret delivery.
3. **PDF page images require rendering.** Real PDF fixtures (such as Garden Fresh's) need owner-supplied page images or Poppler `pdftoppm`; the harness does not use paid PDF OCR engines.
4. **Interactive web ads are not supported by the HTML/PDF harness.** Mariano's and Jewel-Osco would need a permitted API/feed or later approved browser approach; none is approved now.
5. **No automatic accuracy scorer.** Evaluation against the real page requires a hand-checked ground-truth table or careful manual review of raw JSON; JSON schema validation alone is not enough.
6. **Secret delivery in the sandbox remains broken for project secrets.** Local execution with a shell-only key is the current workaround.

### Quality blockers

1. Zero real flyer pages have been scored. Every quality category is unmeasured.
2. Real flyer risks (small print, multiple columns, membership pricing, multi-buy rules, image quality) are untested.
3. One synthetic flyer is not enough to validate extraction accuracy or consistency.

---

## 10. Recommendation for DC3 — Data Collection Architecture

**Do not design DC3 around unpermitted scrapers or assume public flyer access is reuse permission.**

1. **Rights-first ingestion.** Make a written permission or partner license the entry condition for every source. Store source rights metadata (permission scope, storage/retention limits, image rights, permitted model processing, attribution, revocation/removal duties) next to the source adapter.
2. **Start with the narrowest permitted test path.** Ask Garden Fresh for written permission first because it is one public PDF with clear current dates. Keep Mariano's (Kroger partner) and Jewel-Osco (Albertsons partner) as permission tracks. Keep Sam's Club out unless a written partner feed appears.
3. **Build the collection pipeline only for approved sources.** Separate retrieval, page rendering, extraction, validation, and storage stages. Keep raw flyer pages and raw model outputs separate from validated deal records.
4. **Use a dual-model plus rule-validation design.** Send the same pages to both free models, validate strict JSON, require quotable evidence (printed price text, conditions, dates), and send low-confidence or conflicting items to human review. Never calculate savings when regular price is absent or unclear.
5. **Keep location and date context.** Store retailer, store/ZIP scope, source URL, page reference, retrieval timestamp, flyer validity dates, and observation freshness with every record. A flyer price without store context is not a verified local price.
6. **Do not build on unapproved sources.** A retrieval harness can be ready, but production adapters and database ingestion wait for written permission and real-flyer evidence.
7. **Re-run DC2.1 after permission.** Retrieve 3–5 permitted real flyers, render pages, run both models, preserve outputs, and score all categories in this report before choosing a primary model or starting DC3 implementation.

---

## 11. Steps to unblock the evaluation

1. Request written permission from Garden Fresh Market covering automated retrieval, temporary storage, page rendering/OCR/vision-model processing, storage of extracted deals, commercial display, and archival retention. Record the permission reference in `docs/research/dc2.1-retrieval-harness/sources.json`.
2. After written permission, mark Garden Fresh approved in `sources.json`, run `node retrieve.mjs`, and confirm the fixture manifest has 1 source and the expected pages. Do not bypass any access control.
3. Render the PDF pages to images, or let the evaluation harness run with Poppler `pdftoppm`.
4. On the owner machine only:

```bash
cd docs/research/dc2.1-extraction-eval
node evaluate.mjs --dry-run
export OPENROUTER_API_KEY="your-key"
node evaluate.mjs
```

5. Return the `results/` folder for review. Then update this report with real per-category scores, raw examples, and failure patterns. Do not reuse synthetic results as real flyer evidence.

---

## 12. Files and sources checked

- `docs/research/dc2.1-source-audit.md`
- `docs/research/dc2.1-retrieval-harness/manifest.json` (4 blocked, 0 fixtures)
- `docs/research/dc2.1-retrieval-harness/README.md`, `sources.json`, `retrieve.mjs`
- `docs/research/dc2.1-extraction-eval/evaluate.mjs`, `schema.json`, `README.md`
- `docs/research/dc2-free-vision-model-feasibility.md`
- `docs/research/dc2-test-kit/README.md`
- `docs/research/dc1-retailer-data-source-readiness.md`
- Command output on 2027-01-01: retrieval `manifest.json` summary `{sources_total:4, blocked:4, approved:0, retrieved:0, failed:0, fixtures:0}`; extraction dry-run `Flyers with fixtures: 0 | Pages: 0 | Blocked sources: 4`; `OPENROUTER_API_KEY=MISSING`.

No new raw model outputs exist. No retailer site was scraped. No database, app code, deployment, commit, or push was made.
