#!/usr/bin/env node
// DC2 free vision flyer test.
// Sends the synthetic six-item flyer to free OpenRouter vision models with
// paid fallbacks disabled. Requires Node 22+ (global fetch). No npm packages.
//
// Safeguards:
//   - Uses only model IDs that end in ":free".
//   - Refuses to call a model unless the public catalog and every listed
//     endpoint price for prompt, completion, and request are all 0.
//   - Sends provider.allow_fallbacks = false on every request.
//   - Records the requested model and the model that actually answered.
//   - Records token usage and reported cost.
//   - Stops the whole run if any request reports a charge above $0, or if the
//     response model differs from the requested model.
//   - Never prints or writes the API key.

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const API_BASE = 'https://openrouter.ai/api/v1';
const FLYER_PATH = path.join(HERE, 'flyer-test.png');

const CANDIDATES = [
  'particle-ai/particle-1:free',
  'google/gemma-4-26b-a4b-it:free',
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3.5-super-vl:free',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
];

const PROMPT = `You are reading a weekly grocery store flyer image. Extract every promoted item shown on the flyer.

Return only one JSON object, with no markdown, no code fences, and no text before or after the JSON. Use this shape:

{
  "items": [
    {
      "product_name": "full product name as printed",
      "brand": "brand name or null",
      "size_or_quantity": "package size or quantity as printed, or null",
      "sale_price": "promotional price as printed, for example \\"$1.99/lb\\" or \\"4 for $5\\"",
      "regular_price": "regular price only if a regular price is explicitly printed, otherwise null",
      "promotion_conditions": ["every condition printed for this item, for example loyalty card, limits, coupons, multi-buy requirements, availability, location restrictions"],
      "expiration": "printed expiration or validity date for this item, or null",
      "confidence": 0.0,
      "uncertain_fields": ["names of fields that are unclear or not printed"]
    }
  ]
}

Rules:
1. Use only text that is printed on the flyer. Do not guess or invent values.
2. regular_price must be null when the flyer does not print a regular price for that item.
3. Copy all printed conditions that apply to each item. Include how the offer is earned, any quantity limit, and any restriction.
4. If an expiration or coupon end date is printed for an item, use it.
5. confidence must be a number from 0 to 1. Put unclear or missing fields in uncertain_fields.
6. Do not merge items. Return one object per promoted item.`;

function parseArgs(argv) {
  const opts = {
    dryRun: false,
    outDir: path.join(HERE, 'results'),
    models: [],
    delayMs: 4000,
    maxTokens: 8192,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--help' || a === '-h') {
      console.log(`Usage: node run-test.mjs [options]

  --dry-run            Check catalog prices and endpoint status. Send nothing. No key needed.
  --model <id>         Test one model ID. Repeat for more. Default: all 5 DC2 candidates.
  --models <a,b,c>     Test a comma-separated list of model IDs.
  --out <dir>          Output directory. Default: ./results next to this script.
  --delay-ms <ms>      Wait between requests. Default: 4000 (fits the 20 RPM free limit).
  --max-tokens <n>     Output token cap. Default: 8192.
`);
      process.exit(0);
    } else if (a === '--model') {
      const value = argv[++i];
      if (!value) {
        console.error('Missing value for --model. Use --help.');
        process.exit(1);
      }
      opts.models.push(value);
    } else if (a === '--models') {
      const value = argv[++i];
      if (!value) {
        console.error('Missing value for --models. Use --help.');
        process.exit(1);
      }
      opts.models.push(...value.split(',').map((s) => s.trim()).filter(Boolean));
    } else if (a === '--out') opts.outDir = path.resolve(argv[++i]);
    else if (a === '--delay-ms') opts.delayMs = Number(argv[++i]);
    else if (a === '--max-tokens') opts.maxTokens = Number(argv[++i]);
    else {
      console.error(`Unknown option: ${a}. Use --help.`);
      process.exit(1);
    }
  }
  if (opts.models.length === 0) opts.models = [...CANDIDATES];
  return opts;
}

const opts = parseArgs(process.argv.slice(2));

function isZeroPrice(value) {
  if (value === undefined || value === null || value === '') return true;
  const n = Number(value);
  return Number.isFinite(n) && n === 0;
}

function nonzeroPriceFields(pricing) {
  if (!pricing || typeof pricing !== 'object') return ['<missing pricing>'];
  return Object.entries(pricing).filter(([, v]) => !isZeroPrice(v)).map(([k]) => k);
}

function safeFileName(modelId) {
  return modelId.replace(/[^a-zA-Z0-9._:-]+/g, '_').replace(/:/g, '-') + '.json';
}

async function fetchJson(url, headers = {}, timeoutMs = 30000) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // keep raw text below
  }
  return { status: res.status, ok: res.ok, json, text };
}

function shortError(json, text) {
  const msg = json?.error?.message || json?.message || text || '';
  return String(msg).slice(0, 500);
}

function stripFences(text) {
  return String(text)
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

async function main() {
  if (!opts.models.every((m) => m.endsWith(':free'))) {
    console.error('STOP: every model ID must end with ":free". Paid model IDs are blocked.');
    process.exit(2);
  }

  // Step 1: public catalog price preflight. No key, no billing.
  console.error('Checking public OpenRouter catalog prices (no model call)...');
  const catalogRes = await fetchJson(`${API_BASE}/models`);
  if (!catalogRes.ok || !Array.isArray(catalogRes.json?.data)) {
    console.error(`STOP: could not read OpenRouter catalog (HTTP ${catalogRes.status}).`);
    process.exit(2);
  }
  const catalog = catalogRes.json.data;

  const preflight = [];
  let priceBlocked = false;

  for (const modelId of opts.models) {
    const entry = catalog.find((m) => m.id === modelId);
    const epRes = await fetchJson(`${API_BASE}/models/${modelId}/endpoints`);
    const endpoints = Array.isArray(epRes.json?.data?.endpoints) ? epRes.json.data.endpoints : [];
    const info = {
      model: modelId,
      inCatalog: Boolean(entry),
      catalogPricing: entry?.pricing ?? null,
      catalogBadPrices: entry ? nonzeroPriceFields(entry.pricing) : ['<not in catalog>'],
      endpointStatus: epRes.status,
      endpoints: endpoints.map((ep) => ({
        name: ep.name || null,
        provider: ep.provider_name || null,
        status: ep.status ?? null,
        uptime_30m: ep.uptime_last_30m ?? null,
        pricing: ep.pricing ?? null,
        context_length: ep.context_length ?? null,
        max_completion_tokens: ep.max_completion_tokens ?? null,
        supports_response_format: Array.isArray(ep.supported_parameters)
          ? ep.supported_parameters.includes('response_format')
          : false,
      })),
    };
    info.endpointsWithNonzeroPrice = info.endpoints
      .filter((ep) => nonzeroPriceFields(ep.pricing).length > 0)
      .map((ep) => ep.name || ep.provider || '<unnamed endpoint>');

    const okPrice = entry && info.catalogBadPrices.length === 0 && info.endpoints.length > 0 && info.endpointsWithNonzeroPrice.length === 0;
    info.priceCheck = okPrice ? 'PASS (zero price)' : 'BLOCKED (missing or non-zero price)';
    if (!okPrice) priceBlocked = true;
    preflight.push(info);

    console.error(`\n${modelId}`);
    console.error(`  catalog price check: ${info.priceCheck}`);
    if (!entry) console.error('  not found in the public model catalog');
    else if (info.catalogBadPrices.length) console.error(`  non-zero catalog price fields: ${info.catalogBadPrices.join(', ')}`);
    if (info.endpoints.length === 0) console.error(`  endpoints: none listed (HTTP ${info.endpointStatus})`);
    for (const ep of info.endpoints) {
      console.error(`  endpoint: ${ep.name || ep.provider} | status ${ep.status} | uptime ${ep.uptime_30m}% | price prompt ${ep.pricing?.prompt ?? '?'} / completion ${ep.pricing?.completion ?? '?'}`);
    }
    if (info.endpointsWithNonzeroPrice.length) {
      console.error(`  non-zero endpoint prices: ${info.endpointsWithNonzeroPrice.join(', ')}`);
    }
  }

  if (priceBlocked) {
    console.error('\nSTOP: at least one selected model is not verified as zero-price at every endpoint. No request was sent.');
    process.exit(2);
  }

  if (opts.dryRun) {
    console.error('\nDRY RUN complete. All selected models passed the zero-price check. No model request was sent.');
    return;
  }

  // Step 2: credential check. Read from env only; never log the value.
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    console.error('\nSTOP: OPENROUTER_API_KEY is not set in this shell.');
    console.error('Set it for this terminal only, for example:');
    console.error('  export OPENROUTER_API_KEY="your-key"      (macOS/Linux)');
    console.error('  $env:OPENROUTER_API_KEY="your-key"        (PowerShell)');
    console.error('Do not save the key in a file inside the repository.');
    process.exit(1);
  }

  await fs.mkdir(opts.outDir, { recursive: true });
  const flyerBytes = await fs.readFile(FLYER_PATH);
  const imageB64 = flyerBytes.toString('base64');
  const flyerSha256 = crypto.createHash('sha256').update(flyerBytes).digest('hex');

  const runMeta = {
    started_at: new Date().toISOString(),
    flyer: 'flyer-test.png',
    flyer_sha256: flyerSha256,
    flyer_bytes: flyerBytes.length,
    api_base: API_BASE,
    max_tokens: opts.maxTokens,
    delay_ms: opts.delayMs,
    candidates: [],
  };

  let stopReason = null;
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    'X-Title': 'Grocery Bunny DC2 Vision Test',
  };

  for (let idx = 0; idx < preflight.length; idx++) {
    const info = preflight[idx];
    const modelId = info.model;
    const ep = info.endpoints[0];
    const supportsResponseFormat = info.endpoints.some((e) => e.supports_response_format);

    const record = {
      requested_model: modelId,
      actual_model: null,
      endpoint_provider: ep?.provider ?? null,
      http_status: null,
      ok: false,
      latency_ms: null,
      usage: null,
      reported_cost_usd: null,
      generation_total_cost_usd: null,
      model_mismatch: false,
      json_parse_ok: false,
      json_parse_error: null,
      error: null,
      raw_content: null,
      parsed: null,
      preflight: info,
      requested_at: new Date().toISOString(),
    };

    console.error(`\n[${idx + 1}/${preflight.length}] Calling ${modelId} ...`);
    const body = {
      model: modelId,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: PROMPT },
            { type: 'image_url', image_url: { url: `data:image/png;base64,${imageB64}` } },
          ],
        },
      ],
      max_tokens: opts.maxTokens,
      provider: { allow_fallbacks: false },
      usage: { include: true },
    };
    if (supportsResponseFormat) body.response_format = { type: 'json_object' };

    const started = Date.now();
    let res;
    try {
      const response = await fetch(`${API_BASE}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(180000),
      });
      const text = await response.text();
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        // keep raw text
      }
      res = { status: response.status, ok: response.ok, json, text };
    } catch (err) {
      res = { status: null, ok: false, json: null, text: String(err?.message || err) };
    }
    record.latency_ms = Date.now() - started;
    record.http_status = res.status;

    if (!res.ok) {
      record.error = `HTTP ${res.status}: ${shortError(res.json, res.text)}`;
      console.error(`  FAIL: ${record.error}`);
    } else {
      const j = res.json || {};
      record.ok = true;
      record.actual_model = j.model ?? null;
      record.usage = j.usage ?? null;
      record.reported_cost_usd = j.usage?.cost ?? null;
      record.response_id = j.id ?? null;

      if (record.actual_model !== modelId) {
        record.model_mismatch = true;
        console.error(`  STOP: requested ${modelId}, but the response model was ${record.actual_model}.`);
      } else {
        console.error(`  answer model: ${record.actual_model}`);
      }

      const content = j.choices?.[0]?.message?.content ?? null;
      record.raw_content = content;
      if (typeof content !== 'string') {
        record.json_parse_error = 'No text content in choices[0].message.content';
      } else {
        try {
          record.parsed = JSON.parse(stripFences(content));
          record.json_parse_ok = Boolean(record.parsed && Array.isArray(record.parsed.items));
          if (!record.json_parse_ok) record.json_parse_error = 'JSON parsed, but no "items" array found';
        } catch (err) {
          record.json_parse_error = String(err?.message || err);
        }
      }

      console.error(
        `  HTTP ${res.status} | ${record.latency_ms} ms | tokens prompt ${record.usage?.prompt_tokens ?? '?'} / completion ${record.usage?.completion_tokens ?? '?'} / total ${record.usage?.total_tokens ?? '?'} | reported cost ${record.reported_cost_usd ?? 'unknown'}`
      );
      console.error(`  JSON: ${record.json_parse_ok ? 'OK' : 'FAIL'}`);

      // Independent cost and model check from the generation record.
      if (record.response_id) {
        const gen = await fetchJson(`${API_BASE}/generation?id=${encodeURIComponent(record.response_id)}`, {
          Authorization: `Bearer ${apiKey}`,
        });
        if (gen.ok && gen.json?.data) {
          record.generation_total_cost_usd = gen.json.data.total_cost ?? null;
          record.generation_model = gen.json.data.model ?? null;
          record.generation_tokens_prompt = gen.json.data.tokens_prompt ?? null;
          record.generation_tokens_completion = gen.json.data.tokens_completion ?? null;
          console.error(`  generation record: model ${record.generation_model ?? '?'} | total_cost ${record.generation_total_cost_usd ?? '?'}`);
        } else {
          console.error(`  generation record: not available (HTTP ${gen.status})`);
        }
      }
    }

    // Save before deciding to stop, so the evidence is kept.
    const outFile = path.join(opts.outDir, safeFileName(modelId));
    await fs.writeFile(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
    console.error(`  saved: ${outFile}`);

    const costReadings = [];
    const addReading = (label, value) => {
      if (value === null || value === undefined) return;
      const n = Number(value);
      costReadings.push({ label: `${label}=${value}`, amount: Number.isFinite(n) ? n : null });
    };
    addReading('usage.cost', record.reported_cost_usd);
    addReading('generation.total_cost', record.generation_total_cost_usd);

    runMeta.candidates.push({
      requested_model: modelId,
      actual_model: record.actual_model,
      http_status: record.http_status,
      ok: record.ok,
      json_parse_ok: record.json_parse_ok,
      latency_ms: record.latency_ms,
      usage: record.usage,
      reported_cost_usd: record.reported_cost_usd,
      generation_total_cost_usd: record.generation_total_cost_usd,
      result_file: path.basename(outFile),
    });

    if (record.ok) {
      const charged = costReadings.find((c) => c.amount !== null && c.amount > 0);
      const verifiedZero = costReadings.length > 0 && costReadings.every((c) => c.amount === 0);

      if (charged) {
        stopReason = `A charge was reported for ${modelId} (${costReadings.map((c) => c.label).join(', ')}). Stopped to avoid more charges.`;
        console.error(`\nSTOP: ${stopReason}`);
        break;
      }

      if (!verifiedZero) {
        const detail = costReadings.length ? costReadings.map((c) => c.label).join(', ') : 'no cost was reported';
        stopReason = `Cost could not be verified as $0 for ${modelId} (${detail}). Stopped to avoid unverified charges.`;
        console.error(`\nSTOP: ${stopReason}`);
        break;
      }
    }

    if (record.model_mismatch) {
      stopReason = `The response model (${record.actual_model}) did not match the requested model (${modelId}). Stopped to avoid routing to an unverified model.`;
      console.error(`\nSTOP: ${stopReason}`);
      break;
    }

    if (idx < preflight.length - 1) {
      await new Promise((r) => setTimeout(r, opts.delayMs));
    }
  }

  runMeta.finished_at = new Date().toISOString();
  runMeta.stopped_reason = stopReason;
  await fs.writeFile(path.join(opts.outDir, 'run-meta.json'), JSON.stringify(runMeta, null, 2) + '\n', 'utf8');

  console.error(`\nDone. Results saved in ${opts.outDir}`);
  console.error(`Score them with: node "${path.join(HERE, 'score.mjs')}" "${opts.outDir}"`);
}

main().catch((err) => {
  console.error(`Unexpected error: ${err?.message || err}`);
  process.exit(1);
});
