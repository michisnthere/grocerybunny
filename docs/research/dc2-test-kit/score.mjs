#!/usr/bin/env node
// Score DC2 flyer test results against ground-truth.json.
// Usage:
//   node score.mjs                     (scores every result in ./results)
//   node score.mjs results/
//   node score.mjs results/particle-ai_particle-1-free.json
// No npm packages needed. Node 22+.

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const GT_PATH = path.join(HERE, 'ground-truth.json');

const args = process.argv.slice(2);
const targets = args.length ? args.map((p) => path.resolve(p)) : [path.join(HERE, 'results')];

function stripFences(text) {
  return String(text)
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function isAbsent(value) {
  if (value === null || value === undefined) return true;
  if (typeof value === 'number') return false;
  const s = String(value).trim().toLowerCase();
  if (s === '') return true;
  if (['null', 'none', 'n/a', 'na', 'not shown', 'not printed', 'not listed', 'not available', 'no regular price', 'no regular price shown', 'absent'].includes(s)) return true;
  return /^not\s+(shown|printed|listed|stated|available)/.test(s);
}

function priceNumbers(value) {
  if (value === null || value === undefined) return [];
  const s = String(value).replace(/,/g, '');
  const matches = s.match(/\d+(?:\.\d+)?/g) || [];
  return matches.map(Number).filter(Number.isFinite);
}

function hasAmount(value, expectedAmounts) {
  const nums = priceNumbers(value);
  return expectedAmounts.some((exp) => nums.some((n) => Math.abs(n - exp) < 0.005));
}

function matchesPattern(value, pattern) {
  return new RegExp(pattern, 'i').test(String(value ?? ''));
}

function allPatterns(value, patterns) {
  return patterns.every((p) => matchesPattern(value, p));
}

function getText(value) {
  if (Array.isArray(value)) return value.map((v) => String(v)).join(' ; ');
  if (value === null || value === undefined) return '';
  return String(value);
}

function scoreItem(gtItem, outItem) {
  const checks = {};

  if (!outItem) {
    for (const k of ['product_name', 'brand', 'size', 'sale_price', 'regular_price', 'conditions', 'expiration', 'confidence']) checks[k] = false;
    return { checks, failures: ['item not found in model output'] };
  }

  const failures = [];
  const productName = getText(outItem.product_name);
  checks.product_name = allPatterns(productName, gtItem.name_groups);
  if (!checks.product_name) failures.push(`product_name = ${JSON.stringify(outItem.product_name ?? null)}`);

  const brand = getText(outItem.brand);
  checks.brand = matchesPattern(brand, gtItem.brand_pattern);
  if (!checks.brand) failures.push(`brand = ${JSON.stringify(outItem.brand ?? null)}`);

  const size = getText(outItem.size_or_quantity);
  checks.size = allPatterns(size, gtItem.size_groups);
  if (!checks.size) failures.push(`size_or_quantity = ${JSON.stringify(outItem.size_or_quantity ?? null)}`);

  // Sale price
  const saleText = getText(outItem.sale_price);
  const saleAmounts = [gtItem.sale_price.amount, ...(gtItem.sale_price.alternate_amounts || [])];
  const saleAmountOk = hasAmount(outItem.sale_price, saleAmounts);
  const saleUnitOk = gtItem.sale_price.unit_pattern ? matchesPattern(saleText, gtItem.sale_price.unit_pattern) : true;
  checks.sale_price = saleAmountOk && saleUnitOk;
  if (!checks.sale_price) failures.push(`sale_price = ${JSON.stringify(outItem.sale_price ?? null)} (expected ${gtItem.sale_price.display})`);

  // Regular price. Absent on the flyer means null or missing only. Any amount is invented.
  if (gtItem.regular_price === null) {
    checks.regular_price = isAbsent(outItem.regular_price);
    if (!checks.regular_price) failures.push(`regular_price invented = ${JSON.stringify(outItem.regular_price)} (flyer shows no regular price)`);
  } else {
    const regText = getText(outItem.regular_price);
    const regAmountOk = hasAmount(outItem.regular_price, [gtItem.regular_price.amount]);
    const regUnitOk = gtItem.regular_price.unit_pattern ? matchesPattern(regText, gtItem.regular_price.unit_pattern) : true;
    checks.regular_price = regAmountOk && regUnitOk;
    if (!checks.regular_price) failures.push(`regular_price = ${JSON.stringify(outItem.regular_price ?? null)} (expected ${gtItem.regular_price.display})`);
  }

  // Promotion conditions
  const condText = Array.isArray(outItem.promotion_conditions)
    ? outItem.promotion_conditions.map((c) => getText(c)).join(' ; ')
    : getText(outItem.promotion_conditions);
  const missingConditions = gtItem.conditions.filter((c) => !matchesPattern(condText, c.pattern)).map((c) => c.label);
  checks.conditions = missingConditions.length === 0;
  if (!checks.conditions) failures.push(`promotion_conditions missing: ${missingConditions.join(', ')} (got ${JSON.stringify(outItem.promotion_conditions ?? null)})`);

  // Expiration
  const expText = getText(outItem.expiration);
  checks.expiration = gtItem.expiration_patterns.some((p) => matchesPattern(expText, p));
  if (!checks.expiration) failures.push(`expiration = ${JSON.stringify(outItem.expiration ?? null)}`);

  // Confidence and uncertainty fields
  const confRaw = outItem.confidence;
  const conf = typeof confRaw === 'number' ? confRaw : Number(confRaw);
  checks.confidence =
    confRaw !== null &&
    confRaw !== undefined &&
    confRaw !== '' &&
    Number.isFinite(conf) &&
    conf >= 0 &&
    conf <= 1 &&
    Array.isArray(outItem.uncertain_fields);
  if (!checks.confidence) failures.push('confidence or uncertain_fields missing or invalid');

  return { checks, failures };
}

function extractPayload(record) {
  if (record && typeof record === 'object' && !Array.isArray(record)) {
    if (record.parsed && Array.isArray(record.parsed.items)) return record.parsed;
    if (Array.isArray(record.items)) return record;
    if (typeof record.raw_content === 'string') {
      try {
        const parsed = JSON.parse(stripFences(record.raw_content));
        if (parsed && Array.isArray(parsed.items)) return parsed;
      } catch {
        return null;
      }
    }
  }
  if (Array.isArray(record)) return { items: record };
  return null;
}

function scoreOutput(gt, payload) {
  const outItems = Array.isArray(payload?.items) ? payload.items : [];
  const used = new Set();
  const perItem = {};
  const allChecks = ['product_name', 'brand', 'size', 'sale_price', 'regular_price', 'conditions', 'expiration', 'confidence'];
  const counts = Object.fromEntries(allChecks.map((c) => [c, 0]));
  const failures = [];

  for (const gtItem of gt.items) {
    let foundIdx = -1;
    for (let i = 0; i < outItems.length; i++) {
      if (used.has(i)) continue;
      const nameText = `${getText(outItems[i]?.product_name)} ${getText(outItems[i]?.brand)}`;
      if (matchesPattern(nameText, gtItem.match)) {
        foundIdx = i;
        break;
      }
    }
    let outItem = null;
    if (foundIdx >= 0) {
      used.add(foundIdx);
      outItem = outItems[foundIdx];
    }
    const res = scoreItem(gtItem, outItem);
    perItem[gtItem.key] = { matched: foundIdx >= 0, ...res };
    for (const c of allChecks) if (res.checks[c]) counts[c]++;
    for (const f of res.failures) failures.push(`${gtItem.key}: ${f}`);
  }

  const extraItems = outItems.filter((_, i) => !used.has(i));
  const matched = gt.items.filter((g) => perItem[g.key].matched).length;
  const noExtraItems = extraItems.length === 0;
  if (!noExtraItems) failures.push(`extra item(s) returned: ${extraItems.map((it) => JSON.stringify(it?.product_name ?? it)).join(', ')}`);

  const pass =
    matched === gt.items.length &&
    noExtraItems &&
    allChecks.every((c) => counts[c] === gt.items.length);

  return { matched, total: gt.items.length, extraItems, noExtraItems, counts, allChecks, perItem, failures, pass };
}

async function collectFiles(target) {
  let stat;
  try {
    stat = await fs.stat(target);
  } catch {
    console.error(`Not found: ${target}`);
    return [];
  }
  if (stat.isFile()) return [target];
  const names = (await fs.readdir(target)).filter((n) => n.endsWith('.json') && n !== 'run-meta.json' && n !== 'ground-truth.json').sort();
  return names.map((n) => path.join(target, n));
}

async function main() {
  let gt;
  try {
    gt = JSON.parse(await fs.readFile(GT_PATH, 'utf8'));
  } catch (err) {
    console.error(`Could not read ground truth at ${GT_PATH}: ${err.message}`);
    process.exit(1);
  }

  const files = [];
  for (const t of targets) files.push(...(await collectFiles(t)));
  if (files.length === 0) {
    console.error('No result files found. Run run-test.mjs first, or pass a result file path.');
    process.exit(1);
  }

  for (const file of files) {
    let record;
    try {
      record = JSON.parse(await fs.readFile(file, 'utf8'));
    } catch (err) {
      console.log(`\n=== ${path.basename(file)} ===\nCould not read JSON: ${err.message}`);
      continue;
    }

    const requested = record?.requested_model ?? record?.model_requested ?? record?.model ?? path.basename(file, '.json');
    const actual = record?.actual_model ?? record?.model_actual ?? null;
    console.log(`\n=== ${requested} ===`);
    console.log(`file: ${path.relative(process.cwd(), file)}`);
    if (actual !== null) console.log(`actual model: ${actual}${actual !== requested ? '  <-- MISMATCH' : ''}`);
    if (record?.http_status !== undefined) console.log(`HTTP status: ${record.http_status}`);
    if (record?.usage) {
      console.log(`tokens: prompt ${record.usage.prompt_tokens ?? '?'} / completion ${record.usage.completion_tokens ?? '?'} / total ${record.usage.total_tokens ?? '?'}`);
    }
    if (record?.reported_cost_usd !== undefined) console.log(`reported cost: ${record.reported_cost_usd === null ? 'not reported' : '$' + record.reported_cost_usd}`);
    if (record?.generation_total_cost_usd !== undefined && record.generation_total_cost_usd !== null) {
      console.log(`generation record cost: $${record.generation_total_cost_usd}`);
    }
    if (record?.latency_ms !== undefined) console.log(`latency: ${record.latency_ms} ms`);
    if (record?.error) console.log(`request error: ${record.error}`);

    const payload = extractPayload(record);
    if (!payload) {
      console.log('JSON parse: FAIL');
      console.log(`reason: ${record?.json_parse_error ?? 'no "items" array in output'}`);
      console.log('RESULT: FAIL');
      continue;
    }
    console.log('JSON parse: OK');

    const score = scoreOutput(gt, payload);
    console.log(`items matched: ${score.matched}/${score.total} | extra items: ${score.extraItems.length}`);
    for (const c of score.allChecks) console.log(`  ${c}: ${score.counts[c]}/${score.total}`);
    console.log(`no invented or extra items: ${score.noExtraItems ? 'yes' : 'no'}`);
    console.log(`RESULT: ${score.pass ? 'PASS' : 'FAIL'}`);
    if (score.failures.length) {
      console.log('failures:');
      for (const f of score.failures) console.log(`  - ${f}`);
    }
  }
}

main().catch((err) => {
  console.error(`Unexpected error: ${err?.message || err}`);
  process.exit(1);
});
