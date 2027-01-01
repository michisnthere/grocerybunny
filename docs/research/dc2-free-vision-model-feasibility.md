# DC2 — Free Vision Model Feasibility Investigation

**Investigation date:** 2027-01-01  
**Scope:** Read-only evaluation of genuinely free vision models that could extract structured grocery promotions from weekly-ad PDFs and images. No provider was integrated. No application code, schema, migration, dependency, deployment, environment file, or live infrastructure was changed. No paid API calls or paid fallback routing were used or configured.

**Labels:**

- **Verified (public)** — observed directly in official provider documentation or a live public API on 2027-01-01.
- **Verified (live check)** — observed in a direct public query to the OpenRouter API on 2027-01-01.
- **Verified (live extraction test)** — measured in the owner's local run of the synthetic flyer on 2027-01-01, with no paid fallback.
- **Advertised / unverified** — stated by the provider, but not confirmed by a live extraction test.
- **Blocked** — could not be checked because the needed credential was not visible to the test runner.
- **Unknown** — not established by available evidence.

**Extraction test status:** **COMPLETED on the owner's machine on 2027-01-01 (synthetic flyer only).** The test kit ran in a local Windows PowerShell shell with `OPENROUTER_API_KEY` set for the run only. Two of five candidates returned HTTP 200 and valid JSON: `particle-ai/particle-1:free` and `google/gemma-4-26b-a4b-it:free`. Both scored **PASS**: 6/6 items, 6/6 on every scored field, no extra items, and reported cost `$0`. `google/gemma-4-31b-it:free` returned HTTP 429. Both NVIDIA Nemotron models returned HTTP 503. The separate generation-record endpoint returned HTTP 404 for the two successful calls. All other provider extraction claims remain advertised or untested.

**DC2.1 real flyer update (2027-01-01):** Real retailer flyer evaluation is **BLOCKED**. DC2.1.1 approved no source for automated testing, so there are 0 real fixtures and 0 raw model outputs. No real flyer has been scored. The PASS results above are for the synthetic fictional flyer only. See `docs/research/dc2.1-real-flyer-evaluation.md`.

---

## 1. Decision summary

**Recommended provider: OpenRouter, using the free endpoint `particle-ai/particle-1:free`.**

| Reason | Evidence |
| --- | --- |
| It passed the live extraction test at zero cost. | Owner test 2027-01-01: HTTP 200, valid JSON, 6/6 items, 6/6 on every scored field, no invented regular prices, reported cost `$0`, 27,832 ms. |
| It is verified healthy and free at check time. | Live check 2027-01-01: endpoint status `0`, uptime 100 %, prompt and completion price `0`. |
| It supports the needed output controls. | Text + image input, 1,048,576-token context, JSON `response_format` and `structured_outputs` listed as supported parameters. |
| It uses the credential the project already arranged. | One OpenRouter key covers the free model; no separate provider signup is needed for the pilot. |
| Its free daily quota fits shared catalog refresh. | OpenRouter free limit is 50 requests per day with under 10 credits purchased. A shared weekly-ad refresh needs a few requests per flyer, not per user. |

**Conditions and risks:**

1. **Quality is validated on one clean synthetic flyer only.** Run 3–5 real public flyers through the same kit before building an adapter. Real flyers may be harder to read.
2. **Free-route privacy terms are weak.** Earlier model-page data showed the Particle free route with `training=true` and `retainsPrompts=true`. Do not send private user data to this route. Weekly-ad flyers are public advertising material, but confirm this use fits the provider terms.
3. **Pin the route.** Set `provider.allow_fallbacks = false` so the request cannot silently move to a paid endpoint.
4. **Availability can change.** The free route is healthy today. Keep a fallback plan; the first fallback also passed the test flyer.
5. **Cost verification was single-source.** OpenRouter's generation-record endpoint returned HTTP 404 during the run, so `$0` came from the response's reported `usage.cost` only.

**First fallback (verified on the same test flyer):** **`google/gemma-4-26b-a4b-it:free` on OpenRouter** also passed with 6/6 on every field at reported cost `$0`. It answered faster (17,876 ms) and used fewer tokens (1,358 total) than Particle-1. Its free-route data policy shows `training=false` but `retainsPrompts=true` with 55-day retention. Use it if Particle-1 fails quality or availability checks.

**Fallback if OpenRouter free-route terms are unacceptable:** **Groq Free plan with `qwen/qwen3.8-27b`**. It has clearer data terms (no training, zero-data-retention option) and official vision plus JSON-schema support, but a small free daily limit (100 requests/day, 200K tokens/day) and a "Preview" evaluation caveat that needs confirmation before commercial use. It was not live-tested in DC2.

**Do not use now:**

- **NVIDIA Nemotron 3.5 Super VL free (`:free`)** — returned HTTP 503 in the live test, matching the upstream image outage in Section 2.
- **NVIDIA Nemotron 3 Nano Omni free** — returned HTTP 503 in the live test; status `-5` with low uptime.
- **Gemma 4 31B free** — returned HTTP 429 (rate limit) on this run. It was not scored. Retry it alone later if it is needed.
- **Mistral, Hugging Face Inference Providers, GitHub Models, Cerebras trial, Cohere Trial** — no usable free commercial path (see Section 4).
- **Gemini** — excluded by owner decision. Do not debug it.

---

## 2. Why `nvidia/nemotron-3.5-super-vl:free` returns HTTP 503 for images

The failure is an **upstream NVIDIA outage, not a client problem**.

- **Verified (public):** NVIDIA's hosted multimodal endpoint has returned `503 content safety screening is temporarily unavailable` for image and video requests since about 2026-12-19. Text requests still work.
- Multiple public reports (NVIDIA Developer Forums, GitHub issues and pull requests, 2026-12-11 through 2026-12-28) show:
  - Every image request fails, including a 178-byte single-colour PNG.
  - The failure happens on a direct NVIDIA API call and through OpenRouter.
  - The failure is independent of image type, size, or prompt.
- Text requests on the same model work and cost $0.
- **Live check 2027-01-01:** the OpenRouter NVIDIA endpoint reported status `-2` and 90 % uptime over the last 30 minutes. Earlier in the investigation it reported status `-5` with 0 % uptime. The Nemotron 3 Nano Omni free endpoint reported status `-5` and about 16.7 % uptime.

**Conclusion:** do not build on this endpoint now. Recheck it later, or use a candidate with a healthy endpoint.

Reference threads:

- `https://forums.developer.nvidia.com/t/nemotron-3-5-super-vl-on-the-hosted-api-every-request-with-an-image-or-video-returns-503-content-safety-screening-is-temporarily-unavailable/392968`
- `https://forums.developer.nvidia.com/t/nemotron-3-5-super-vl-http-503-error-for-image-inputs-bug-id-7349905/393998`
- `https://forums.developer.nvidia.com/t/nvidia-nim-multimodal-inference-returns-http-503-content-safety-screening-is-temporarily-unavailable/393302`

---

## 3. OpenRouter free vision candidates

All rows come from the public OpenRouter model catalog and endpoint API, filtered to models with price `0` and image input, plus a live endpoint query on 2027-01-01.

| Model ID | Input | Context / max output | Structured output | Live endpoint status / uptime | Earlier free-route data policy | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `particle-ai/particle-1:free` | Text + image | 1,048,576 / 943,718 | `response_format`, `structured_outputs` | **status 0, 100 %** | `training=true`, `retainsPrompts=true`, `canPublish=false` | **Primary candidate.** Live test: **PASS 6/6**, `$0`, 27.8 s. Privacy weak on the free route. |
| `google/gemma-4-26b-a4b-it:free` | Text + image + video | 262,144 / 32,768 | `response_format` | **status 0, 100 %** | `training=false`, `retainsPrompts=true`, retention 55 days, `requiresUserIDs=true` | **First fallback.** Live test: **PASS 6/6**, `$0`, 17.9 s. Text is retained 55 days. |
| `google/gemma-4-31b-it:free` | Text + image + video | 262,144 / 32,768 | `response_format` | **status 0, 100 %** | Same as Gemma 4 26B | Larger sibling. Live test: HTTP 429 (rate limit), not scored. |
| `nvidia/nemotron-3.5-super-vl:free` | Text + image + video | 1,000,000 / 131,072 | `response_format`, `structured_outputs` | status `-2`, 90 % | `training=true`, `retainsPrompts=true` | **Unavailable for images now** (Section 2). Live test: HTTP 503. |
| `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` | Text + image + video + audio | 256,000 / 65,536 | No `response_format` listed | status `-5`, ~16.7 % | `training=true`, `retainsPrompts=true` | Unstable and weaker JSON control. Avoid. Live test: HTTP 503. |
| `openrouter/free` | Text + image | 200,000 | Listed on alias | No endpoints returned | Unknown | Auto-router: the model changes per request, so output is not deterministic. Not suitable as a primary extractor. |

Notes:

- The pricing field for all listed endpoints is `0` for prompt and completion.
- The endpoint API returned data-policy fields as empty on the live check. The policy values above come from the OpenRouter model-page statistics recorded earlier on 2027-01-01.
- `openrouter/free` returned no endpoint list. Do not rely on it.
- Audio-only free entries (Lyria) are excluded because they cannot read images.

### OpenRouter free-tier limits (verified public)

| Limit | Value |
| --- | --- |
| Requests per minute | 20 |
| Requests per day with under 10 credits purchased | 50 |
| Requests per day after 10 or more credits purchased | 1,000 |
| Credit card required for free models | No |
| Negative account balance | Blocks free models |
| Paid fallback prevention | Set `provider.allow_fallbacks = false` |
| Input image formats | PNG, JPEG, WebP, GIF, by URL or base64 data URL |
| PDF input | Supported; non-native models get parsed by the selected PDF engine |

**PDF warning:** OpenRouter's PDF path uses an engine. `mistral-ocr` costs $2 per 1,000 pages and is paid. `cloudflare-ai` is free and recommended. If PDFs are sent, set `cloudflare-ai` explicitly. Do not use the default if the default could select a paid engine. Sending rendered page images is simpler and avoids the PDF engine choice.

---

## 4. Other providers checked

| Provider | Free access | Card or payment needed | Vision + JSON | Limits | Data / commercial terms | Status |
| --- | --- | --- | --- | --- | --- | --- |
| **Groq** | Free plan account | No card listed for Free plan | `qwen/qwen3.8-27b`: image input, 131K context, 16,384 max output, JSON object and JSON schema (strict), 3 images per request | 10 RPM, 100 RPD, 8K TPM, 200K TPD (official account limits page) | No training on data; no retention by default; abuse logs up to 30 days; optional zero-data-retention; Services Agreement bars training; Preview model has an evaluation-only caveat | **Advertised free, not live-tested** — terms-friendlier fallback. Need account and key. |
| **Cloudflare Workers AI** | Free allocation 10,000 Neurons per day, resets 00:00 UTC | No card required for Free plan | Gemma 4 26B and Qwen 3.8 27B support vision and `response_format` | 300 RPM default text-generation limit; stops at daily free limit unless on Workers Paid | Zero data retention; no training on customer content | **Advertised free, not live-tested** — good fallback. Need account and API token. |
| **Z.ai (Zhipu)** | `glm-4.6v-flash` listed free (input, output, cache) | Card not clearly required for free models | Image, video, and file input; vision OCR and attribute extraction; `json_object` response format | Rate limits not published; shown after sign-in; free tier likely low concurrency | No training except abuse, safety, or feedback; retention vague; no zero-data-retention without separate written agreement | **Advertised free, not live-tested** — possible fallback. |
| **Cohere Trial** | Trial key, 1,000 calls/month, 20 RPM | No card required | Command A Vision, images, 20 images per request | Trial key is **not permitted for production or commercial use** | Enterprise data commitments apply only to paying customers | **Reject for Grocery Bunny** — non-commercial only. |
| **Mistral** | Old help page described a free Experiment plan; current docs say Free mode includes **no API usage** and requests return HTTP 402 | Paid plan or pay-as-you-go needed for API | N/A without paid access | N/A | Old free plan trained on data | **Reject** — free API access not verified. |
| **Hugging Face Inference Providers** | Free accounts receive no monthly credits; PRO $9/month includes $2 credits | Paid for usable credits | N/A | N/A | N/A | **Reject** — no effective free tier. |
| **GitHub Models** | Retired 2026-07-30 | N/A | N/A | N/A | N/A | **Reject** — service retired. |
| **Cerebras trial** | $5 trial credit for 30 days | Card required | N/A | N/A | N/A | **Reject** — card required. |
| **Google AI Studio / Gemini** | Excluded by owner | N/A | N/A | N/A | N/A | **Out of scope.** Do not debug. |
| **ModelScope, Requesty, AMD Developer Cloud, Moondream, others** | Not vetted in depth | Unknown | Unknown | Unknown | Unknown | **Not evaluated.** |

**Verified free access vs advertised free access:**

- **Verified free by live request:** OpenRouter free models Particle-1 and Gemma 4 26B returned HTTP 200 with reported cost `$0` on the synthetic flyer test, and both passed the field-level score (Section 5). Gemma 4 31B returned HTTP 429; NVIDIA models returned HTTP 503.
- **Verified free today (public facts only):** Cloudflare's free daily Neuron allocation and no-card rule; Groq's Free-plan docs; Z.ai's free model listing.
- **Advertised but unverified by live request:** Groq, Cloudflare, and Z.ai free access, because no account credentials were available.
- **Advertised but not usable for this project:** Cohere Trial (non-commercial), Mistral, Hugging Face, Cerebras, GitHub Models.

---

## 5. Test design and live results (run 2027-01-01)

### Synthetic flyer

A representative fictional grocery flyer image was generated because no project-owned flyer asset exists, and external flyer use raises terms concerns.

- Size: 1200 × 1600 PNG, plus an image-only PDF copy.
- Header: fictional "Harvest Lane Market" weekly ad, valid Jan 1–7, 2027.
- Six items chosen to cover all required fields:

| # | Item | Size | Sale price | Regular price shown? | Condition | Expiration |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Harvest Lane Boneless Chicken Breast | Family Pack 4 lb | $1.99/lb | Yes, $2.49/lb | With loyalty card | Jan 7 |
| 2 | Orchard Best Honeycrisp Apples | 3 lb bag | $4.99 | Yes, $6.49 | Limit 2 per household | Jan 7 |
| 3 | Meadow Fresh Whole Milk | 1 gallon | $2.99 | Yes, $3.79 | With digital coupon | Coupon ends Jan 5 |
| 4 | Blue Harbor Albacore Tuna | 5 oz can | 4 for $5 | No | Must buy 4 | Jan 7 |
| 5 | Baker's Choice Sourdough Bread | 24 oz loaf | $3.49 | No | While supplies last | Jan 7 |
| 6 | Green Valley Roast Beef | Sliced 1 lb | $12.99/lb | No | Deli counter only | Jan 7 |

The flyer also has small-print notes for validity, store availability, limits, and typo disclaimers. The three items without a regular price test whether the model invents one.

### Test script

The standalone test kit is in `docs/research/dc2-test-kit/`. The owner ran it in a local Windows PowerShell shell because project secrets did not reach the agent sandbox. The kit contains the flyer PNG and PDF, `ground-truth.json`, `run-test.mjs`, `score.mjs`, and a README with the commands. It needs Node 22.9+ and no npm install.

Commands from the kit folder:

```bash
node run-test.mjs --dry-run          # public zero-price check, no key, no request
export OPENROUTER_API_KEY="..."       # shell only, never a file in the repo
node run-test.mjs                    # call each free candidate once
node score.mjs                       # score results against ground truth
```

The script sends the PNG as a base64 data URL to each candidate with:

- A strict JSON prompt asking for item name, brand, size or quantity, sale price, regular price only when printed, promotion conditions, expiration, confidence, and uncertain fields.
- A zero-price preflight on the public catalog and every listed endpoint; it stops before any call if a model is missing or if any price field is not `0`.
- `provider.allow_fallbacks = false` so no paid endpoint can be used.
- `usage: { include: true }` and the generation record to capture reported cost.
- Model ID check: the script records the requested model and the model that actually answered, and stops on a mismatch.
- A stop rule: the script stops the whole run if any request reports a cost above `$0`, or if a successful request has no numeric cost from either source that shows `$0`.
- JSON mode where the endpoint lists it.
- Recorded fields: HTTP status, latency, error text, raw content, token usage, reported cost, JSON parse errors, and a field-by-field score against ground truth.

### Live results (owner machine, Windows, 2027-01-01)

The command `node run-test.mjs` ran the zero-price preflight, then sent one request per candidate with `provider.allow_fallbacks = false`. The command completed all five requests. The owner then ran `node score.mjs`.

| Model | Model in response | HTTP | Latency | Tokens (prompt / completion / total) | Reported cost | JSON | Score |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `particle-ai/particle-1:free` | `particle-ai/particle-1:free` | 200 | 27,832 ms | 1,448 / 2,191 / 3,639 | `$0` | Valid, 6 items | **PASS** — 6/6 on all fields, 0 extra items |
| `google/gemma-4-26b-a4b-it:free` | `google/gemma-4-26b-a4b-it:free` | 200 | 17,876 ms | 636 / 722 / 1,358 | `$0` | Valid, 6 items | **PASS** — 6/6 on all fields, 0 extra items |
| `google/gemma-4-31b-it:free` | n/a | 429 | 365 ms | n/a | Not reported | None | **FAIL** — provider rate limit |
| `nvidia/nemotron-3.5-super-vl:free` | n/a | 503 | 1,120 ms | n/a | Not reported | None | **FAIL** — provider error |
| `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` | n/a | 503 | 324 ms | n/a | Not reported | None | **FAIL** — provider error |

Notes on the run:

- **Passing fields:** for both passing models, the score was 6/6 on product name, brand, size, sale price, regular price, promotion conditions, expiration, and confidence/uncertain fields. Both returned 0 extra items. The three flyer items with no printed regular price did not get an invented regular price.
- **Model check:** the `model` field in each successful response matched the requested model ID. The key was set in PowerShell for the run and removed after (`Remove-Item Env:OPENROUTER_API_KEY`). No key appears in the results or this report.
- **Cost check:** both successful calls reported `usage.cost = 0`. The separate generation-record check (`GET /api/v1/generation`) returned **HTTP 404** for both calls, so the `$0` figure rests on the response's reported usage cost, not a second independent record.
- **Preflight status:** at run time, Particle-1, Gemma 26B, and Gemma 31B endpoints showed status `0` with 100 % uptime. Nemotron 3.5 showed status `-2` with 96.7 % uptime. Nemotron Nano showed status `-5` with 23.3 % uptime.
- **Failed calls:** the HTTP 429 on Gemma 31B and the HTTP 503 on both NVIDIA models occurred before any JSON was returned. The score lists each as `FAIL` because no items were returned; they are availability failures, not measured extraction-quality failures.
- **Evidence location:** the raw result files were written to `docs/research/dc2-test-kit/results/` on the owner's machine. That folder is gitignored and is not in the repository. This report records the console summary and score output supplied by the owner.

### Pass conditions and measured outcome

| Check | Pass condition | Measured on 2027-01-01 |
| --- | --- | --- |
| HTTP and JSON reliability | All 6 items returned; valid JSON against the schema, or a clearly reported parse error | Particle-1 and Gemma 26B: valid JSON with 6 items. Gemma 31B: HTTP 429. Both NVIDIA models: HTTP 503. |
| Product name and brand | Correct or clearly marked uncertain for 6/6 items | 6/6 for both passing models |
| Size or quantity | Correct for 6/6 items, including "4 lb family pack", "3 lb bag", "1 gallon", "5 oz can", "24 oz loaf", "1 lb sliced" | 6/6 for both passing models |
| Sale price | Correct for 6/6 items, including multi-buy "4 for $5" | 6/6 for both passing models |
| Regular price | Correct for the 3 items that show one; **null or absent for the 3 that do not** — invented regular prices are a fail | 6/6 for both passing models; no invented regular prices |
| Promotion conditions | Loyalty card, limit 2, digital coupon, must buy 4, while supplies last, and deli counter only all present | 6/6 for both passing models |
| Expiration | Jan 7 for the weekly items; Jan 5 for the coupon item, or marked uncertain | 6/6 for both passing models |
| Confidence and uncertain fields | Low confidence or explicit uncertainty where text is unclear; no false certainty | 6/6 for both passing models |
| Latency and rate limits | Within the 20 RPM and 50 RPD free limits; note per-request latency | Particle-1: 27.8 s. Gemma 26B: 17.9 s. Five requests total fit the free limits. Gemma 31B still returned HTTP 429. |

**Outcome:** Particle-1 and Gemma 4 26B meet every pass condition on the synthetic flyer. Gemma 4 31B and the NVIDIA models have no quality result from this run.

---

## 6. Limitations and open questions

- **Only one clean synthetic flyer was tested.** The measured quality comes from a single 1200 × 1600 flyer with six simple items. Real flyers may be noisy, rotated, multi-column, or low resolution. No real retailer flyer was tested. DC2.1 real flyer evaluation remains blocked because no retailer source was approved for automated retrieval; see `docs/research/dc2.1-real-flyer-evaluation.md`.
- **Cost verification was single-source in the live run.** The generation-record endpoint returned HTTP 404, so cost `$0` is based on `usage.cost` in the responses, not a second independent record.
- **Only two free models returned extraction results.** Gemma 4 31B hit HTTP 429. Both NVIDIA models returned HTTP 503. Groq, Cloudflare, and Z.ai free tiers were not live-tested.
- **Point-in-time data.** Status, uptime, limits, and terms were recorded on 2027-01-01 and can change.
- **Free-route privacy differs from the paid route.** Particle-1's free OpenRouter route showed training and prompt-retention flags. The provider's direct policy differs. Treat the free route as public-data-only until confirmed otherwise in writing. Gemma 26B's free route showed no training but 55-day prompt retention.
- **Free limits are small.** 50 requests/day on OpenRouter is enough for shared weekly-ad refresh but not for per-user or per-item calls. Groq's 200K tokens/day is tighter if many images are sent.
- **PDF parsing can add cost.** Image-only flyers have no text layer, so rendering pages to images is the safer path. Avoid OpenRouter's paid OCR engine.
- **Commercial-use terms need review.** OpenRouter, Particle AI, Groq (Preview model), Cloudflare, and Z.ai terms must be reviewed before production use. Legal review is still needed; nothing here is legal advice.

---

## 7. Recommendation and next steps

### Recommended provider: OpenRouter free route with `particle-ai/particle-1:free`

Measured on the synthetic flyer on 2027-01-01: **PASS 6/6 on every field, reported cost `$0`, 27,832 ms, 3,639 tokens.** `google/gemma-4-26b-a4b-it:free` also passed (6/6, `$0`, 17,876 ms, 1,358 tokens) and is the first fallback. This choice is **provisional**: real flyer scoring in DC2.1 is blocked, so no production choice should rely on synthetic data alone.

Use Particle-1 as the first pilot extractor for weekly-ad flyer images, under these rules:

1. **Images only first.** Render PDF pages to PNG before sending, or send the flyer image directly. Do not send PDFs until the extraction path is proven.
2. **No paid fallback.** Set `provider.allow_fallbacks = false` and use only the `:free` model ID.
3. **Request JSON schema output.** Ask for all required fields, and require `null` plus an uncertainty note when a value is not printed.
4. **Validate every response.** Reject and quarantine any item with an invented regular price, missing condition, or malformed JSON.
5. **Keep private data out.** Only public weekly-ad content goes to this route.
6. **Respect the quota.** 20 requests per minute and 50 per day. Batch items per flyer and cache results; refresh shared catalog per flyer, not per user.
7. **Fallback order:** `google/gemma-4-26b-a4b-it:free` on OpenRouter (verified PASS on the same test flyer), then Groq `qwen/qwen3.8-27b` (Free plan, not live-tested), then Cloudflare Workers AI Gemma 4 26B (not live-tested).

### Open items before integration

1. **Test on real public flyers (DC2.1).** **Blocked as of 2027-01-01:** no source is approved for automated retrieval, so 0 real fixtures and 0 raw outputs exist. Obtain written permission first (Garden Fresh is the best first request), then run 3–5 permitted flyers through `docs/research/dc2.1-extraction-eval/` and inspect the raw JSON outputs. Check `docs/research/dc2.1-real-flyer-evaluation.md`. Retry `google/gemma-4-31b-it:free` alone later to check whether the HTTP 429 was transient.
2. **Review terms.** Confirm that sending public flyer images for automated extraction fits OpenRouter and Particle AI terms, and confirm whether Grocery Bunny may store extracted promotion data. Compare Gemma 26B's 55-day retention with Particle-1's free-route training flag.
3. **Recheck status and cost before launch.** Confirm Particle-1 is still free and healthy. Check the OpenRouter activity page for `$0` charges, because the generation-record endpoint returned HTTP 404.
4. **Review Groq Preview terms** before using it as the terms-friendlier fallback in production.

### Integration status

None. No provider is wired into Grocery Bunny. No adapter, dependency, schema, API route, or background job was added. Existing retailer research and application code are unchanged.

---

## 8. Sources

All accessed 2027-01-01.

- OpenRouter model catalog: `https://openrouter.ai/api/v1/models`
- OpenRouter endpoint API: `https://openrouter.ai/api/v1/models/<slug>/endpoints`
- OpenRouter limits: `https://openrouter.ai/docs/api-reference/limits`
- OpenRouter provider logging and data policy: `https://openrouter.ai/docs/guides/privacy/provider-logging`
- OpenRouter PDFs: `https://openrouter.ai/docs/guides/overview/multimodal/pdfs`
- OpenRouter image understanding: `https://openrouter.ai/docs/guides/overview/multimodal/image-understanding`
- OpenRouter endpoints API reference: `https://openrouter.ai/docs/api/api-reference/endpoints/list-all-endpoints-for-a-model`
- Groq vision: `https://console.groq.com/docs/vision`
- Groq rate limits: `https://console.groq.com/docs/rate-limits`
- Groq structured outputs: `https://console.groq.com/docs/structured-outputs`
- Groq data use: `https://console.groq.com/docs/your-data`
- Groq Services Agreement: `https://console.groq.com/docs/legal/services-agreement`
- Cloudflare Workers AI pricing: `https://developers.cloudflare.com/workers-ai/platform/pricing/`
- Cloudflare Workers AI data use: `https://developers.cloudflare.com/workers-ai/platform/data-usage/`
- Cloudflare Workers AI model pages: `https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/`, `https://developers.cloudflare.com/workers-ai/models/qwen3.8-27b/`, `https://developers.cloudflare.com/workers-ai/models/llama-3.2-11b-vision-instruct/`
- Z.ai pricing and free model: `https://docs.z.ai/guides/overview/pricing`, `https://docs.bigmodel.cn/cn/guide/models/free/glm-4.6v-flash`
- Z.ai terms and privacy: `https://docs.z.ai/legal-agreement/terms-of-use`, `https://docs.z.ai/legal-agreement/privacy-policy`
- Cohere rate limits and pricing: `https://docs.cohere.com/docs/rate-limits`, `https://cohere.com/pricing`
- Mistral free access and usage limits: `https://help.mistral.ai/en/articles/455206-how-can-i-try-the-api-for-free-with-the-experiment-plan`, `https://docs.mistral.ai/admin/billing-usage/usage-limits`
- Hugging Face Inference Providers pricing: `https://huggingface.co/docs/api-inference/pricing`
- GitHub Models retirement: `https://docs.github.com/en/github-models/about-github-models`
- NVIDIA Developer Forums outage threads (listed in Section 2)
- Owner's local run of the DC2 test kit (Windows PowerShell, 2027-01-01): `node run-test.mjs` and `node score.mjs` console output
