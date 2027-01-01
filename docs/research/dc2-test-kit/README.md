# DC2 free vision flyer test kit

A standalone test kit for the DC2 report. It sends one synthetic six-item grocery flyer to free OpenRouter vision models and scores the extraction against known answers.

This kit is not part of the Grocery Bunny app. No app code imports it, and it does not change any provider integration.

## Files

| File | Purpose |
| --- | --- |
| `flyer-test.png` | Synthetic 1200 × 1600 flyer, "Harvest Lane Market" weekly ad, valid Jan 1–7, 2027. Six fictional items. |
| `flyer-test.pdf` | Image-only PDF copy of the same flyer (optional). |
| `ground-truth.json` | The six items and their correct fields, conditions, and dates. |
| `run-test.mjs` | Sends the flyer to each free model with safeguards and saves results. |
| `score.mjs` | Scores saved results against `ground-truth.json`. |

## Requirements

- Node.js 22.9 or newer. The scripts use the built-in `fetch`, so there is no `npm install`.
- An `OPENROUTER_API_KEY` set in your shell for this run only. Never commit it or paste it into a report.

## Steps

Run these commands from this folder (`docs/research/dc2-test-kit`).

### 1. Check prices first (no key, no model call)

```bash
node run-test.mjs --dry-run
```

This reads the public OpenRouter catalog and endpoint list. It shows each model's price and endpoint status. It stops if any selected model is missing or has a non-zero price.

### 2. Set the key in your shell only

macOS / Linux:

```bash
export OPENROUTER_API_KEY="your-key"
```

PowerShell:

```powershell
$env:OPENROUTER_API_KEY="your-key"
```

Do not write the key into any file in this folder.

### 3. Run the six-item flyer test

```bash
node run-test.mjs
```

This calls these free models in order, one request each:

1. `particle-ai/particle-1:free` (primary)
2. `google/gemma-4-26b-a4b-it:free`
3. `google/gemma-4-31b-it:free`
4. `nvidia/nemotron-3.5-super-vl:free` (expected HTTP 503 for images; useful to confirm)
5. `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free`

Each request waits 4 seconds, which fits the 20 requests-per-minute free limit. Five requests total fit the 50 requests-per-day free limit.

To test only one model, or a chosen list, repeat `--model`:

```bash
node run-test.mjs --model particle-ai/particle-1:free
node run-test.mjs --model particle-ai/particle-1:free --model google/gemma-4-26b-a4b-it:free
```

Results are saved as JSON files in `results/`. `results/run-meta.json` records the run details with no key.

### 4. Score the output against the ground truth

```bash
node score.mjs
```

Or point at a folder or file:

```bash
node score.mjs results
node score.mjs results/particle-ai_particle-1-free.json
```

The score shows, for each model:

- JSON parse result
- items matched out of 6, and any extra items
- pass counts for product name, brand, size, sale price, regular price, conditions, expiration, and confidence
- a list of failures
- overall `PASS` or `FAIL`

## Safeguards in `run-test.mjs`

- **Free models only:** every model ID must end with `:free`.
- **Zero-price check before each run:** it reads the public catalog and every listed endpoint. If prompt, completion, request, or any other price field is not `0`, it stops before sending any request. It exits with code 2.
- **No paid fallback:** every request sends `provider: { allow_fallbacks: false }`.
- **Model check:** it records the model that actually answered. If it differs from the requested model, it stops the run.
- **Cost check:** it records `usage.cost` from the response, requests `usage: { include: true }`, and also reads the generation record (`/api/v1/generation`). If either reports a cost above `$0`, it stops the run immediately. If a successful request has no cost value from either source, or a value is not a number, it also stops the run. A successful request must be verified as `$0` before the next model is called.
- **Key safety:** the key is read from the environment only. The scripts never print it and never write it to result files.
- **Raw evidence kept:** the full model text, parsed JSON, token usage, cost, latency, HTTP status, and errors are saved per model, even for failed requests.

## Test design

| # | Item | Size | Sale price | Regular price printed? | Condition | Expiration |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Harvest Lane Boneless Chicken Breast | Family Pack 4 lb | $1.99/lb | Yes, $2.49/lb | With loyalty card | Jan 7 |
| 2 | Orchard Best Honeycrisp Apples | 3 lb bag | $4.99 | Yes, $6.49 | Limit 2 per household | Jan 7 |
| 3 | Meadow Fresh Whole Milk | 1 gallon | $2.99 | Yes, $3.79 | With digital coupon | Coupon ends Jan 5 |
| 4 | Blue Harbor Albacore Tuna | 5 oz can | 4 for $5 | No | Must buy 4 | Jan 7 |
| 5 | Baker's Choice Sourdough Bread | 24 oz loaf | $3.49 | No | While supplies last | Jan 7 |
| 6 | Green Valley Roast Beef, Sliced | 1 lb | $12.99/lb | No | Deli counter only | Jan 7 |

Three items have no printed regular price. The score fails any model that invents a regular price for those items.

## Score rules (short version)

- **Regular price:** `null`, missing, or an explicit "not shown" value passes on items 4–6. Any amount fails.
- **Sale price:** the amount must match. For the tuna, `$5`, `4 for $5`, or `$1.25 each` pass; the "must buy 4" condition is checked separately. For the chicken and roast beef, the price must state a per-pound unit.
- **Conditions and expiration:** each printed condition and date must appear in that item's fields. For milk, the expiration must show Jan 5 or include the coupon end date.
- **Extra items:** any extra item fails the score for that model.
- **Overall pass:** every check must pass for all six items.

## Sharing results

After the run, you can send the `results/` folder back into the chat. The files contain no API key. Only the model output, usage, cost, and status are stored.
