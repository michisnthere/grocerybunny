# DC4.4 — Extraction Evaluation & POC Decision

**Evaluation date:** 2027-01-02 (UTC)  
**Phase:** DC4 — First Retailer Proof of Concept  
**Mode:** Evaluation gate only. No extraction was run. No application code, database, migration, dependency, deployment, or production data was changed.

**Evaluation status:** **BLOCKED — DC4.3 is not complete.**  
**Recommendation:** **Stop this evaluation for now. Complete DC4.3 before making any accuracy, reliability, cost, or POC decision.**

This document records missing evidence only. It does not claim that the tested approach succeeded or failed.

---

## 1. Executive summary

The DC4.4 prerequisite gate is not met. DC4.1 and DC4.2 are complete, but there is no committed DC4.3 report, no committed manually verified reference set, no model outputs, and no scoring results to evaluate.

On 2027-01-02, repository inspection found:

- `docs/research/dc4.1-garden-fresh-source-retrieval.md` exists.
- `docs/research/dc4.2-single-flyer-processing-feasibility.md` exists and recommends **Proceed with limitations** for one controlled, private-household experiment.
- `docs/research/dc4.3-real-flyer-extraction-experiment.md` does not exist.
- The latest commit is `a7abac7` because DC4.2 was committed; no later DC4.3 commit exists.
- No DC4.3 model results, reference-set file, run metadata, or scoring files are in the repository.

A preparatory DC4.3 attempt in the previous turn retrieved the target flyer once from the official source and confirmed that its size and SHA-256 matched DC4.1. It also prepared a temporary reference set and experiment runner. However, no OpenRouter API key was visible in the command environment, so no model request was made. The temporary flyer, extracted text, page images, draft reference set, and runner were deleted at about 03:55 UTC on 2027-01-02. The interrupted preparation was never committed as a DC4.3 result.

**Consequence:** DC4.4 cannot calculate field accuracy, deal accuracy, precision, recall, error rates, latency, token usage, or inference cost. Any such number would be invented. The correct next action is to complete DC4.3 with a working project secret and the approved free model, then re-run DC4.4.

---

## 2. Inputs and experiment scope

### Documents read for the prerequisite gate

| File | Status | Relevance |
| --- | --- | --- |
| [DC4.1 — Garden Fresh Market Source & Retrieval Feasibility](dc4.1-garden-fresh-source-retrieval.md) | **Present** | Defines the official source, flyer identity, permission matrix, technical findings, and unresolved questions. |
| [DC4.2 — Single-Flyer Processing Feasibility & Permission Assessment](dc4.2-single-flyer-processing-feasibility.md) | **Present** | Recommends **Proceed with limitations** for one private-household experiment and defines the DC4.3 boundaries. |
| `docs/research/dc4.3-real-flyer-extraction-experiment.md` | **Missing** | DC4.3 is a required input. Its absence blocks DC4.4. |

### Target flyer carried forward from DC4.1

| Item | Recorded value | Status |
| --- | --- | --- |
| Retailer | Garden Fresh Market | Carried forward from DC4.1 |
| Official flyer page | `https://www.gardenfreshmarket.com/weekly-flyer` | Carried forward |
| Flyer PDF link | `https://www.gardenfreshmarket.com/s/Garden_Fresh_177159-pl2n.pdf` | Carried forward |
| Sale dates | 12/30/26–01/05/27 | Carried forward |
| Format | PDF 1.6, 4 pages | Carried forward |
| Size | 10,243,927 bytes | Carried forward |
| SHA-256 | `35f64987d884cc7ef50a49d24ebd8d85c6d96573df4565f010270a40d78213cc` | Matched during the interrupted DC4.3 preparation |

No retailer-owned product names, prices, flyer images, or raw extracted content are included in this report.

### What the interrupted DC4.3 preparation did and did not do

**Done locally, then deleted:**

- One retrieval from the official weekly-flyer link on 2027-01-02 at about 03:24 UTC.
- The response was `application/pdf`, 10,243,927 bytes, with the same SHA-256 as DC4.1.
- Local text extraction and four page images were prepared for a 36-item draft reference set.
- A local experiment runner was prepared for four approaches: vision, raw text, layout-aware text, and vision plus layout text.

**Not done:**

- No OpenRouter model request was sent.
- No model output was produced or scored.
- No ground-truth comparison was performed.
- No DC4.3 report was written or committed.
- No results directory or raw model result file was created.

The temporary artifacts were removed before this report. The repository was clean at the start of DC4.4.

---

## 3. Reference set and scoring methodology

### Status

**Not available for evaluation.** There is no committed DC4.3 output showing a finalized manually verified reference set. The temporary draft reference set from the interrupted preparation was deleted and was never validated as a DC4.3 deliverable.

### Missing evidence needed for scoring

1. **Final reference set:** A manually verified set that covers ordinary sale prices, regular/sale pairs, per-pound and per-unit prices, multi-buy offers, brand-specific offers, store-specific conditions, and difficult layouts.
2. **Separate model outputs:** Raw outputs from each tested model and approach, kept separate from the reference set.
3. **Tracing information:** Page, section, and approximate location for each reference item and each model output item.
4. **Scoring rules:** Clear rules for matching item names and variants, comparing prices and units, treating missing fields, handling ambiguous source text, and counting duplicates or unsupported items.
5. **Score records:** Counts and item-level decisions that show how each metric was calculated.

### Scoring method

**No scoring method was executed because no model outputs exist.** The planned comparison could use the categories below, but no result is assigned:

| Category | Meaning | Status |
| --- | --- | --- |
| Correct extraction | Output matches the verified source value or a clearly acceptable equivalent. | Not evaluated |
| Incorrect extraction | Output is present but conflicts with the source value. | Not evaluated |
| Missing extraction | A source item or field is absent from the output. | Not evaluated |
| Unsupported or invented extraction | Output contains a value not supported by the source. | Not evaluated |
| Ambiguous source information | The source itself is unclear or admits more than one reading. | Not evaluated |
| Correctly flagged uncertainty | The model marks a missing or unclear field as uncertain. | Not evaluated |

---

## 4. Accuracy results

### Status

**No accuracy result can be calculated.** There are no model outputs and no completed reference set.

| Required measure | Result | Denominator / note |
| --- | --- | --- |
| Product name accuracy | **Not calculated** | No outputs; no verified reference set in DC4.3. |
| Brand accuracy | **Not calculated** | No outputs. |
| Sale price accuracy | **Not calculated** | No outputs. |
| Regular price accuracy | **Not calculated** | No outputs. |
| Unit and package-size accuracy | **Not calculated** | No outputs. |
| Multi-buy and quantity-condition accuracy | **Not calculated** | No outputs. |
| Promotion-condition accuracy | **Not calculated** | No outputs. |
| Sale-date accuracy | **Not calculated** | No outputs. |
| Store/location applicability accuracy | **Not calculated** | No outputs. |
| Disclaimer and restriction handling | **Not calculated** | No outputs. |
| Field-level accuracy | **Not calculated** | No valid field comparisons exist. |
| Deal-level exact-match accuracy | **Not calculated** | No complete model deals exist. |
| Precision and recall for detected deals | **Not calculated** | No true-positive, false-positive, or false-negative counts exist. |
| False-positive rate | **Not calculated** | No detected deals to check. |
| Missed-deal rate | **Not calculated** | No completed source reference set and no outputs. |
| Price error rate | **Not calculated** | No output prices to compare. |
| Promotion-condition error rate | **Not calculated** | No output conditions to compare. |
| Location-condition error rate | **Not calculated** | No output location conditions to compare. |

The denominator for every metric is **unknown or zero because the experiment was not run**. No percentage should be inferred from this report.

**Sample size:** zero model outputs. A single four-page flyer would not establish general retailer-wide performance even after a completed run. It could only show whether the tested workflow is worth a second experiment.

---

## 5. False positives and missed deals

### False positives

**Not measured.** There are no extracted deals to compare with the original flyer. No claim can be made about duplicate items, merged items, extra items, invented prices, invented regular prices, invented conditions, or incorrect product associations.

### Missed deals

**Not measured.** No model output exists to compare with the flyer. No claim can be made about coverage, page omissions, missed departments, or missed store-specific sections.

### Representative error examples

**None available.** This report cannot provide model error examples because no model response exists. Using synthetic DC2 results as real-flyer examples would be incorrect.

---

## 6. Price and promotion-condition error analysis

### Status

**Not performed.** No model response contains a price or condition from the target flyer to inspect.

The key risks identified in DC4.1 and DC4.2 remain **untested** on this real flyer:

- Product names and prices may be separated in the PDF text layer.
- Dense multi-column blocks may cause wrong item-price pairing.
- Regular and sale price pairs may be confused or regular prices invented.
- Per-pound, per-unit, package-size, and multi-buy offers may be normalized incorrectly.
- Store-specific conditions may be dropped or treated as universal.
- Disclaimers and validity dates may be lost or attached to the wrong item.
- Ambiguous blocks with multiple variants or prices may be split or merged incorrectly.

These are known risks, not measured findings. Deterministic validation rules have not been designed or tested against real model output.

---

## 7. Reliability and runtime

### Status

**Not evaluated.** No request was made in DC4.3, so there is no request success rate, timeout record, rate-limit record, parsing result, schema-validation result, latency measurement, or consistency result.

| Measure | Result | Explanation |
| --- | --- | --- |
| Requests attempted | **0** | No OpenRouter API key was visible; no model call was sent. |
| Successful request rate | **Not calculated** | Denominator is zero. |
| Model availability during the experiment | **Not measured in DC4.3** | A public preparation check listed both candidate free endpoints at status 0 and zero price, but no inference call tested them. |
| Timeouts | **None observed** | No request was made. |
| Rate limits | **None observed** | No request was made. |
| JSON parse failures | **Not measured** | No output text. |
| Schema-validation failures | **Not measured** | No structured output. |
| Runtime and latency | **Not measured** | No model response. |
| Consistency across approaches | **Not measured** | No approach was run. |
| Repeatability | **Not measured** | No successful run exists. |

### Public preparation observations only

On 2027-01-02, public OpenRouter metadata listed:

- `particle-ai/particle-1:free`: zero price, status `0`, free endpoint with `training=true` and `retainsPrompts=true`.
- `google/gemma-4-26b-a4b-it:free`: zero price, status `0`, free endpoint with `training=false`, `retainsPrompts=true`, and 55-day retention.

DC4.2 requires that the experiment not use a free endpoint that may train on inputs. The Particle free endpoint is excluded by that rule. The Gemma endpoint is a known no-training route, but it is not ZDR and retains prompts for 55 days. These are preflight observations, not experiment results. A resumed DC4.3 must re-check the policy and status at run time.

---

## 8. Token usage and inference cost

### Status

**No usage or cost data exists.** No request was made.

| Item | Result |
| --- | --- |
| Requests with token usage | **0** |
| Prompt tokens | **Not measured** |
| Completion tokens | **Not measured** |
| Total tokens | **Not measured** |
| Reported inference cost | **Not measured** |
| Independent generation-record cost | **Not measured** |
| Paid fallback or paid add-on charge | **None observed**, because no request was sent |
| Free-only constraint tested | **No** |

A lack of charges in this report does not prove that a future run will be free or that all infrastructure costs are zero. A resumed DC4.3 must still use only free models, disable paid fallback, check reported cost, and stop if free inference is unavailable.

---

## 9. Operational suitability

### Status

**Cannot be determined from this evaluation.** There is no real-flyer extraction output to assess.

The workflow is not yet shown to handle:

- Dense multi-column layouts.
- Product and price association.
- Regular versus sale prices.
- Per-pound versus per-unit pricing.
- Multi-buy offers.
- Store-specific promotions.
- Missing or unclear details.
- Source and page provenance.
- Expired promotions and validity dates.

DC4.1 and DC4.2 provide technical and permission context, not extraction accuracy evidence. The temporary reference set and experiment runner did not produce results, so they cannot support a suitability claim.

Deterministic validation is also untested. No rule has been evaluated for catching missing prices, invented regular prices, wrong units, wrong multi-buy quantities, or missing location conditions. AI output remains candidate data only and cannot approve or publish a deal under OD-07.

---

## 10. Limitations

1. **Missing DC4.3 deliverable:** The required report is absent from the repository.
2. **Missing model results:** No raw outputs, parsed outputs, or score files exist.
3. **Missing finalized reference set:** The draft temporary set was deleted and was not a completed DC4.3 artifact.
4. **No model calls:** The OpenRouter API key was missing from the command environment during the interrupted DC4.3 attempt.
5. **One flyer only:** Even a completed experiment would cover one 4-page flyer from one retailer. It would not establish general performance.
6. **Temporary cleanup:** The flyer, page renders, text extraction, draft reference set, and runner were removed. They are not available for inspection or scoring.
7. **Time sensitivity:** The target flyer sale window is 12/30/26–01/05/27. DC4.3 may proceed only while the official page still offers that exact flyer and the hash matches. Do not use archived copies or substitute a different flyer without authorization.
8. **Source restrictions remain:** DC4.2’s permission limits still apply. This report does not authorize recurring retrieval, production storage, publication, or use with other retailers.
9. **Provider constraints remain:** Free-model availability, training policy, and retention can change. The final free-model allowlist remains an owner decision.
10. **No legal conclusion:** The DC4.2 permission assessment remains an interpretation, not a guarantee or legal advice.

---

## 11. Final POC recommendation

**Stop this evaluation — blocked, not a technical rejection.**

The tested approach cannot be judged from missing evidence. Do not move to validation design, data integration, or implementation based on this report. Do not claim success, failure, accuracy, reliability, or cost savings.

**Smallest steps to unblock DC4.3 and then DC4.4:**

1. Save a free OpenRouter API key as the project secret `OPENROUTER_API_KEY` in Settings → Project settings → Secrets. Do not put the key in the repository or paste it into chat.
2. Confirm the official weekly-flyer page still offers the exact flyer identified in DC4.1, with the same sale dates and SHA-256. If it does not, stop and ask the owner how to proceed; do not use an archived copy or a different flyer.
3. Complete DC4.3 under every DC4.2 boundary: one retrieval, local text/vision processing, approved free models only, no paid fallback, no training endpoint, temporary local storage, and deletion of raw artifacts within 7 days.
4. Produce the required DC4.3 report with the final manually verified reference set methodology, experiment methods, model settings, aggregate validation observations, runtime, token usage, cost, failure analysis, and provenance. Commit only the report and evaluation metadata, not flyer content or raw outputs.
5. Re-run this DC4.4 evaluation against the completed DC4.3 evidence. Only then choose one of the four POC categories: Proceed, Proceed with limitations, Revise and retest, or Stop.

**Important:** The current recommendation is not “Stop because the approach is unsuitable.” It is “Stop because the prerequisite evidence is missing.”

---

## 12. Proposed next roadmap step

**Next step: Complete DC4.3 — Real-Flyer Extraction Experiment.**

This is a resumption of the existing DC4 task, not a new roadmap phase. Do not begin DC5 normalization, deterministic validation implementation, or production integration until DC4.3 is complete and DC4.4 can issue an evidence-based decision.

If the target flyer is no longer publicly offered through the reviewed official page when the key is available, the owner must decide whether to pause DC4.3 or approve a new source review. Grocery Bunny must not substitute a historical flyer or another retailer without explicit authorization.

**No development stage is approved by this report.**
