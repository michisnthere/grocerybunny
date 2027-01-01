# DC2.1 Extraction Evaluation Harness

A test-only harness for evaluating real flyer page extraction with two free OpenRouter models:

- `particle-ai/particle-1:free`
- `google/gemma-4-26b-a4b-it:free`

Both models get the **same page images** and the **same extraction prompt**. The harness validates strict JSON, preserves raw responses, and checks cost and routing safeguards. It does not connect to the Grocery Bunny app or any database.

## Current status (2027-01-01)

**No live model evaluation has run.**

Two blockers exist:

1. **No real flyer fixtures are available.** DC2.1.1 approved no source for automated testing. The retrieval harness manifest has 0 retrieved fixtures and 4 blocked sources. Creating fixtures by scraping would violate the audit decision. Do not use synthetic or third-party flyer copies as "real flyer" results.
2. **`OPENROUTER_API_KEY` is missing in the agent command environment.** The key was not available for a live call.

The harness and exact local commands below are ready. When written permission and real fixtures exist, the owner can run them locally.

## Files

| File | Purpose |
| --- | --- |
| `evaluate.mjs` | Evaluation harness. Node 22.9+ built-ins only. No `npm install`. |
| `schema.json` | Strict JSON schema for one flyer page response. |
| `results/` | Local raw responses and run metadata. Gitignored. Not created until a run. |

## Prerequisite: real flyer fixtures

The harness reads `../dc2.1-retrieval-harness/manifest.json` by default. Fixtures must come from a source with written permission and must be retrieved through the DC2.1 retrieval harness or an approved manual process.

Supported fixture assets:

- **Images:** manifest assets with `"kind": "image"` and a `.png`, `.jpg`, `.jpeg`, or `.webp` path. Each image becomes one page.
- **PDFs:** manifest assets with `"kind": "pdf"`. Page images must be available in one of two ways:
  1. Pre-rendered pages next to the PDF at:
     `fixtures/<source-id>/<date>/rendered/<pdf-basename>/page-1.png`, `page-2.png`, ...
  2. Poppler `pdftoppm` installed on the machine. The harness renders pages at 150 DPI into `results/_rendered/`.

The harness does **not** use OpenRouter's PDF parser or paid OCR engines. It sends page images only, consistent with DC2's recommendation.

If no page images can be produced for a PDF, the source is recorded as a fixture error and skipped. Other valid fixtures still run.

## Local commands

Run from this folder (`docs/research/dc2.1-extraction-eval`).

### 1. Dry run (no key, no model calls)

```bash
node evaluate.mjs --dry-run
```

This reads the retrieval manifest, lists real fixture pages and blockers, and checks public OpenRouter catalog prices for both models. It prints `OPENROUTER_API_KEY: SET` or `MISSING` and sends no model request.

Expected now: 0 flyers, 0 pages, 4 blocked sources. `OPENROUTER_API_KEY: MISSING`.

### 2. Set the key in your shell only

macOS / Linux:

```bash
export OPENROUTER_API_KEY="your-key"
```

PowerShell:

```powershell
$env:OPENROUTER_API_KEY="your-key"
```

Never write the key into a file in the repository. Remove it from the shell after the run if you want.

### 3. Run the evaluation

```bash
node evaluate.mjs
```

This sends each page image to both models, one request per page per model. With 2 models and 3–5 flyer pages, that is 6–10 requests, within the 50 requests/day free limit. The default wait between requests is 4 seconds.

Target: **3–5 real flyers total**, ideally covering every eligible retailer at least once. If fewer sources qualify, use multiple flyers or pages from eligible sources only. Never scrape a blocked source to reach the target.

### 4. Inspect the results

Results are saved under:

```
results/<run-timestamp>/<source-id>/<page-safe-name>/<model-safe-name>.json
results/<run-timestamp>/run-meta.json
```

Each result file contains:

- `requested_model`, `actual_model`, `provider`
- `http_status`, `latency_ms`, `error`
- `usage` (prompt/completion/total tokens, reported cost)
- `reported_cost_usd` and `generation_lookup` (independent generation-record attempt)
- `model_mismatch`
- `raw_content` (exact model text, preserved even if invalid)
- `parsed` (parsed JSON or null)
- `json_parse_ok`, `schema_valid`, `schema_errors`
- `page` metadata (`source_id`, `retailer`, `source_url`, `page_ref`, `asset_url`, `retrieved_at`, flyer dates)
- `prompt` (identical for both models)

## Extraction schema

Each model must return one JSON object:

```json
{
  "retailer": "string",
  "source_url": "string",
  "page_ref": "string",
  "flyer_valid_from": "YYYY-MM-DD or null",
  "flyer_valid_to": "YYYY-MM-DD or null",
  "deals": [
    {
      "product_name": "string",
      "brand": "string or null",
      "package_size": "string or null",
      "unit": "string or null",
      "sale_price": "string or null",
      "regular_price": "string or null",
      "promotion_type": "sale | multi_buy | bogo | coupon | membership | other | unknown",
      "quantity_requirements": "string or null",
      "membership_coupon_conditions": ["string"],
      "valid_from": "YYYY-MM-DD or null",
      "expiration": "YYYY-MM-DD or null",
      "confidence": 0.0,
      "uncertain_or_missing": ["string"]
    }
  ],
  "page_uncertain_or_missing": ["string"]
}
```

The full JSON Schema is in `schema.json`. The harness validates required fields, extra fields, types, enum values, date format, confidence range, and metadata echo.

Key extraction rules in the prompt:

- Never invent prices, sizes, brands, dates, conditions, or membership requirements.
- `regular_price` is null unless the flyer explicitly prints a regular/original/was price for that item. Do not calculate it from the sale price.
- `sale_price` preserves the printed offer such as `$1.99/lb`, `$4.99`, `4 for $5`, or `Buy 1 Get 1 Free`. If unclear, use null and put it in `uncertain_or_missing`.
- Preserve BOGO, multi-buy, quantity limits, and membership/coupon conditions. Use `promotion_type` plus `quantity_requirements` and `membership_coupon_conditions`.
- Dates are `YYYY-MM-DD` when printed or unambiguous; otherwise null. A printed flyer-wide date range may apply to items without their own dates, with a note in `uncertain_or_missing`.
- Unclear or missing information goes in `uncertain_or_missing` or `page_uncertain_or_missing`. Do not treat an unclear price as verified savings.

## Cost and routing safeguards

- **Fixed model list:** only `particle-ai/particle-1:free` and `google/gemma-4-26b-a4b-it:free`.
- **Zero-price preflight:** checks the public catalog and every listed endpoint. If any price field is not `0`, it stops before sending any request (exit code 2).
- **No paid fallback:** every request sends `provider: { allow_fallbacks: false }`.
- **No silent model switch:** the response `model` must match the requested model ID. A mismatch stops the run.
- **Cost recording:** records HTTP status, latency, token usage, `usage.cost`, and the generation-record lookup.
- **Stop on charge or unverified cost:** if `usage.cost` or generation cost is above `$0`, or if neither gives a numeric `$0`, the run stops before the next request.
- **Key safety:** the key is read from the shell environment only. It is never printed or written to result files.
- **Raw responses preserved:** every response, including failed or schema-invalid ones, is saved.

If `usage.cost` is absent and `/api/v1/generation` returns HTTP 404 (as seen in the DC2 test), the run stops because cost cannot be verified as `$0`. In that case, check the OpenRouter activity page before running more requests.

## Limits and non-goals

- Does not fetch retailers, render PDFs via paid services, bypass access controls, or create fixtures.
- Does not render JavaScript-only interactive weekly ads.
- Does not integrate with Neon, the application, or production jobs.
- Does not automatically score extraction accuracy against a hand-checked ground truth. Use the raw JSON outputs and schema validation for the evaluation report.
- PDF page rendering depends on owner-supplied page images or Poppler `pdftoppm`. If neither exists, the harness reports a clear fixture error and sends no PDF pages.
