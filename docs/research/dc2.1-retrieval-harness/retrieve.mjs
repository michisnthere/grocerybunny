#!/usr/bin/env node
// DC2.1 test-only flyer retrieval harness.
// Retrieves flyer PDFs or page images ONLY from sources marked approved in
// sources.json. No dependencies beyond Node 22+ (built-in fetch, http, crypto).
//
// Safety rules:
//  - Never fetches a source that is not approved in sources.json.
//  - Never logs in, solves CAPTCHAs, or bypasses bot checks.
//  - Checks robots.txt and waits between requests to the same host.
//  - Restricts downloads to configured hosts and configured PDF/image URL patterns.
//  - Records failures in the manifest; never silently drops a page or image.
//  - Test-only. Not connected to the Grocery Bunny app or database.

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SOURCES_PATH = path.join(HERE, 'sources.json');
const DEFAULT_OUT = path.join(HERE, 'fixtures');
const DEFAULT_MANIFEST = path.join(HERE, 'manifest.json');
const USER_AGENT = 'GroceryBunnyDC21TestHarness/0.1 (test-only; project research)';
const UA_TOKEN = 'grocerybunnydc21testharness';
const MAX_BYTES = 60 * 1024 * 1024;

// Assets matching these patterns are never downloaded unless a config pattern
// explicitly targets one of them (checked later). This keeps logos, styles,
// scripts, icons, and social links out of the fixture directory.
const UNRELATED_ASSET_PATTERN =
  /(^|\/)(logo|logos|icon|icons|sprite|sprites|favicon|font|fonts)|logo\.|icon\.|sprite\.|favicon|facebook\.com|twitter\.com|instagram\.com|pinterest\.|youtube\.com|tiktok\.com|doubleclick|google-analytics|googletagmanager|\/analytics|\.css($|\?)|\.m?js($|\?)|\.woff2?($|\?)|\.svg($|\?)/i;

function parseArgs(argv) {
  const opts = {
    selfTest: false,
    selectedSources: [],
    outDir: DEFAULT_OUT,
    manifestPath: DEFAULT_MANIFEST,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--self-test') opts.selfTest = true;
    else if (a === '--help' || a === '-h') {
      console.log(`Usage: node retrieve.mjs [options]

  --self-test           Run the local harness self-test. No network or retailer site is used.
  --source <id>         Run one source id from sources.json. Repeatable. Only approved ids fetch.
  --out <dir>           Fixture directory. Default: ./fixtures next to this script.
  --manifest <file>     Manifest file. Default: ./manifest.json next to this script.
  --help                Show this help.

Only sources with approval_status "approved_for_testing", eligible_for_testing=true,
and a non-empty permission_record are fetched. Everything else is skipped and
recorded as blocked in the manifest.`);
      process.exit(0);
    } else if (a === '--source') {
      const value = argv[++i];
      if (!value) {
        console.error('Missing value for --source. Use --help.');
        process.exit(1);
      }
      opts.selectedSources.push(value);
    } else if (a === '--out') {
      const value = argv[++i];
      if (!value) {
        console.error('Missing value for --out. Use --help.');
        process.exit(1);
      }
      opts.outDir = path.resolve(value);
    } else if (a === '--manifest') {
      const value = argv[++i];
      if (!value) {
        console.error('Missing value for --manifest. Use --help.');
        process.exit(1);
      }
      opts.manifestPath = path.resolve(value);
    } else {
      console.error(`Unknown option: ${a}. Use --help.`);
      process.exit(1);
    }
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));

function isHttpUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function slug(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'source';
}

function safeFileName(value, fallback) {
  const base = path.basename(String(value || '')).replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^[._]+/, '');
  return base || fallback;
}

function decodeEntities(value) {
  return String(value)
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

function matchAny(value, patterns) {
  return (patterns || []).some((p) => {
    try {
      return new RegExp(p, 'i').test(value);
    } catch {
      return false;
    }
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isApprovedSource(source) {
  return (
    source &&
    source.eligible_for_testing === true &&
    source.approval_status === 'approved_for_testing' &&
    typeof source.permission_record === 'string' &&
    source.permission_record.trim().length > 0
  );
}

function allowedHostsFor(source) {
  if (Array.isArray(source.allowed_hosts) && source.allowed_hosts.length > 0) {
    return source.allowed_hosts.map((h) => String(h).toLowerCase());
  }
  try {
    return [new URL(source.entry_url).host.toLowerCase()];
  } catch {
    return [];
  }
}

function hostIsAllowed(url, source) {
  try {
    return allowedHostsFor(source).includes(new URL(url).host.toLowerCase());
  } catch {
    return false;
  }
}

// ---------- robots.txt and polite request pacing ----------

const robotsCache = new Map();
const lastRequestAt = new Map();

function parseRobots(text) {
  const groups = [];
  let agents = [];
  let rules = [];
  let crawlDelayMs = 0;
  let sawRule = false;

  const flush = () => {
    if (agents.length > 0) groups.push({ agents, rules, crawlDelayMs });
    agents = [];
    rules = [];
    crawlDelayMs = 0;
    sawRule = false;
  };

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === 'user-agent') {
      if (sawRule) flush();
      agents.push(value.toLowerCase());
    } else if (key === 'allow' || key === 'disallow') {
      sawRule = true;
      if (value) rules.push({ type: key, path: value });
    } else if (key === 'crawl-delay') {
      sawRule = true;
      const n = Number(value);
      if (Number.isFinite(n) && n >= 0) crawlDelayMs = Math.round(n * 1000);
    }
  }
  flush();
  return groups;
}

function robotsAllows(groups, pathname) {
  let best = null;
  for (const group of groups) {
    const applies = group.agents.some((a) => a === '*' || a.includes(UA_TOKEN) || a.includes('grocerybunny'));
    if (!applies) continue;
    for (const rule of group.rules) {
      if (!pathname.startsWith(rule.path)) continue;
      if (!best || rule.path.length > best.path.length || (rule.path.length === best.path.length && rule.type === 'allow')) {
        best = rule;
      }
    }
  }
  return !best || best.type === 'allow';
}

function robotsCrawlDelay(groups) {
  let max = 0;
  for (const group of groups) {
    const applies = group.agents.some((a) => a === '*' || a.includes(UA_TOKEN) || a.includes('grocerybunny'));
    if (applies) max = Math.max(max, group.crawlDelayMs || 0);
  }
  return max;
}

async function getRobots(origin) {
  if (robotsCache.has(origin)) return robotsCache.get(origin);
  let entry;
  try {
    const res = await fetch(`${origin}/robots.txt`, {
      headers: { 'User-Agent': USER_AGENT },
      redirect: 'follow',
      signal: AbortSignal.timeout(15000),
    });
    if (res.ok) {
      entry = { groups: parseRobots(await res.text()), error: null };
    } else if (res.status === 404 || res.status === 410) {
      entry = { groups: [], error: null };
    } else {
      entry = { groups: [], error: `robots.txt returned HTTP ${res.status}` };
    }
  } catch (err) {
    entry = { groups: [], error: `robots.txt request failed: ${err?.message || err}` };
  }
  robotsCache.set(origin, entry);
  return entry;
}

async function waitForHost(origin, source, robotsGroups) {
  const configured = Number.isFinite(Number(source.request_delay_ms)) ? Number(source.request_delay_ms) : 1000;
  const delay = Math.max(configured, robotsCrawlDelay(robotsGroups));
  const previous = lastRequestAt.get(origin) || 0;
  const waitMs = previous + delay - Date.now();
  if (waitMs > 0) await sleep(waitMs);
  lastRequestAt.set(origin, Date.now());
}

async function fetchResource(url, source) {
  if (!isHttpUrl(url)) throw new Error(`Not an http(s) URL: ${url}`);
  if (!hostIsAllowed(url, source)) {
    throw new Error(`Host is not in allowed_hosts: ${new URL(url).host}`);
  }
  const parsed = new URL(url);
  const robots = await getRobots(parsed.origin);
  if (robots.error) throw new Error(robots.error);
  if (!robotsAllows(robots.groups, parsed.pathname + parsed.search)) {
    throw new Error(`robots.txt disallows ${parsed.pathname + parsed.search}`);
  }
  await waitForHost(parsed.origin, source, robots.groups);

  let res;
  try {
    res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/pdf,image/*,*/*;q=0.5' },
      redirect: 'follow',
      signal: AbortSignal.timeout(45000),
    });
  } catch (err) {
    throw new Error(`Request failed: ${err?.message || err}`);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);

  const finalUrl = res.url || url;
  if (!hostIsAllowed(finalUrl, source)) {
    throw new Error(`Redirect left allowed_hosts: ${finalUrl}`);
  }
  const declared = Number(res.headers.get('content-length') || 0);
  if (Number.isFinite(declared) && declared > MAX_BYTES) {
    throw new Error(`File is larger than the ${Math.round(MAX_BYTES / 1024 / 1024)} MB limit`);
  }
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length > MAX_BYTES) {
    throw new Error(`File is larger than the ${Math.round(MAX_BYTES / 1024 / 1024)} MB limit`);
  }
  return {
    buffer,
    status: res.status,
    contentType: (res.headers.get('content-type') || '').toLowerCase(),
    finalUrl,
  };
}

// ---------- HTML link and image discovery ----------

function attrFromTag(tag, name) {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = tag.match(re);
  return m ? m[1] ?? m[2] ?? m[3] ?? '' : '';
}

function firstSrcsetUrl(value) {
  if (!value) return '';
  const first = String(value).split(',')[0].trim().split(/\s+/)[0];
  return first || '';
}

function discoverAssets(html, baseUrl, source) {
  const cfg = source.html || {};
  const pdfPatterns = Array.isArray(cfg.pdf_link_patterns) ? cfg.pdf_link_patterns : [];
  const imagePatterns = Array.isArray(cfg.image_patterns) ? cfg.image_patterns : [];
  const seen = new Set();
  const pdfs = [];
  const images = [];

  const consider = (kind, rawHref, order) => {
    const href = decodeEntities(String(rawHref || '').trim());
    if (!href || href.startsWith('#') || /^(data|javascript|mailto|tel):/i.test(href)) return;
    let resolved;
    try {
      resolved = new URL(href, baseUrl).toString();
    } catch {
      return;
    }
    if (!isHttpUrl(resolved) || !hostIsAllowed(resolved, source)) return;
    if (seen.has(resolved)) return;

    const parsed = new URL(resolved);
    const pathAndQuery = parsed.pathname + parsed.search;
    const patterns = kind === 'pdf' ? pdfPatterns : imagePatterns;
    if (!matchAny(resolved, patterns)) return;

    // Always drop logos, icons, styles, scripts, social links, and similar assets.
    if (UNRELATED_ASSET_PATTERN.test(pathAndQuery)) return;

    seen.add(resolved);
    if (kind === 'pdf') pdfs.push({ kind: 'pdf', url: resolved, order });
    else images.push({ kind: 'image', url: resolved, order });
  };

  let order = 0;
  // PDF links: anchors, iframes, embeds, object data.
  for (const m of html.matchAll(/<a\b[^>]*>/gi)) {
    const href = attrFromTag(m[0], 'href');
    if (href) consider('pdf', href, ++order);
  }
  for (const m of html.matchAll(/<(?:iframe|embed)\b[^>]*>/gi)) {
    const src = attrFromTag(m[0], 'src');
    if (src) consider('pdf', src, ++order);
  }
  for (const m of html.matchAll(/<object\b[^>]*>/gi)) {
    const data = attrFromTag(m[0], 'data');
    if (data) consider('pdf', data, ++order);
  }
  // Flyer page images.
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0];
    const src = attrFromTag(tag, 'src') || attrFromTag(tag, 'data-src') || firstSrcsetUrl(attrFromTag(tag, 'srcset'));
    if (src) consider('image', src, ++order);
  }
  return { pdfs, images };
}

// ---------- saving fixtures ----------

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function countPdfPages(buffer) {
  const text = buffer.toString('latin1');
  const pageMatches = text.match(/\/Type\s*\/Page\b/g) || [];
  if (pageMatches.length > 0) return pageMatches.length;
  const counts = [...text.matchAll(/\/Type\s*\/Pages\b[\s\S]{0,500}?\/Count\s+(\d+)/g)]
    .map((m) => Number(m[1]))
    .filter(Number.isFinite);
  return counts.length ? Math.max(...counts) : null;
}

async function savePdf(res, sourceUrl, dir, order, record) {
  const base = safeFileName(new URL(res.finalUrl || sourceUrl).pathname, 'flyer.pdf');
  const filename = `${String(order).padStart(2, '0')}-${base.endsWith('.pdf') ? base : base + '.pdf'}`;
  const filePath = path.join(dir, filename);
  await fs.writeFile(filePath, res.buffer);
  const pageCount = countPdfPages(res.buffer);
  const pages = pageCount
    ? Array.from({ length: pageCount }, (_, i) => ({ page: i + 1, ref: `${filename}#page=${i + 1}` }))
    : [];
  const asset = {
    kind: 'pdf',
    order,
    source_url: sourceUrl,
    final_url: res.finalUrl,
    path: path.relative(HERE, filePath),
    filename,
    http_status: res.status,
    bytes: res.buffer.length,
    content_type: res.contentType,
    sha256: sha256(res.buffer),
    page_count: pageCount,
    pages,
  };
  if (!pageCount) {
    asset.warning = 'PDF page count could not be read; pages list is empty';
    record.failures.push({ kind: 'pdf', url: sourceUrl, error: asset.warning });
  }
  record.assets.push(asset);
}

async function saveImage(res, sourceUrl, dir, order, record) {
  const base = safeFileName(new URL(res.finalUrl || sourceUrl).pathname, 'flyer-image');
  const filename = `${String(order).padStart(2, '0')}-${base}`;
  const filePath = path.join(dir, filename);
  await fs.writeFile(filePath, res.buffer);
  record.assets.push({
    kind: 'image',
    order,
    source_url: sourceUrl,
    final_url: res.finalUrl,
    path: path.relative(HERE, filePath),
    filename,
    http_status: res.status,
    bytes: res.buffer.length,
    content_type: res.contentType,
    sha256: sha256(res.buffer),
  });
}

async function downloadAndSave(candidate, source, dir, record) {
  try {
    const res = await fetchResource(candidate.url, source);
    if (candidate.kind === 'pdf') {
      const isPdfMagic = res.buffer.subarray(0, 5).equals(Buffer.from('%PDF-'));
      if (!res.contentType.includes('application/pdf') && !isPdfMagic) {
        throw new Error(`Expected PDF but got content-type ${res.contentType || 'unknown'}`);
      }
      await savePdf(res, candidate.url, dir, candidate.order, record);
    } else {
      if (!res.contentType.startsWith('image/')) {
        throw new Error(`Expected image but got content-type ${res.contentType || 'unknown'}`);
      }
      await saveImage(res, candidate.url, dir, candidate.order, record);
    }
  } catch (err) {
    record.failures.push({ kind: candidate.kind, url: candidate.url, error: String(err?.message || err) });
  }
}

async function retrieveSource(source, outDir, retrievedAt) {
  const date = retrievedAt.slice(0, 10);
  const dir = path.join(outDir, slug(source.id), date);
  const record = {
    source_id: source.id,
    retailer: source.retailer || source.id,
    entry_url: source.entry_url,
    retrieved_at: retrievedAt,
    flyer_validity: {
      from: source.flyer_valid_from ?? null,
      to: source.flyer_valid_to ?? null,
      source: source.flyer_valid_from || source.flyer_valid_to ? 'source config (permission record)' : 'unknown',
    },
    fixture_dir: path.relative(HERE, dir),
    assets: [],
    failures: [],
    outcome: 'FAILED',
  };

  try {
    const entry = await fetchResource(source.entry_url, source);
    const ct = entry.contentType;
    if (ct.includes('text/html') || ct.includes('application/xhtml')) {
      const html = entry.buffer.toString('utf8');
      const { pdfs, images } = discoverAssets(html, entry.finalUrl, source);
      const candidates = [...pdfs, ...images];
      if (candidates.length === 0) {
        throw new Error('No flyer PDF or image links matched the configured patterns');
      }
      const maxAssets = Number.isFinite(Number(source.max_assets)) ? Number(source.max_assets) : 100;
      if (candidates.length > maxAssets) {
        throw new Error(`Discovered ${candidates.length} assets, above max_assets=${maxAssets}. No assets were downloaded.`);
      }
      await fs.mkdir(dir, { recursive: true });
      for (const candidate of candidates) await downloadAndSave(candidate, source, dir, record);
    } else if (ct.includes('application/pdf')) {
      await fs.mkdir(dir, { recursive: true });
      await savePdf(entry, source.entry_url, dir, 1, record);
    } else if (ct.startsWith('image/')) {
      await fs.mkdir(dir, { recursive: true });
      await saveImage(entry, source.entry_url, dir, 1, record);
    } else {
      throw new Error(`Unsupported content type at entry URL: ${ct || 'unknown'}`);
    }

    if (record.assets.length === 0) throw new Error('No flyer assets were saved');
    record.outcome = record.failures.length > 0 ? 'RETRIEVED_WITH_ERRORS' : 'RETRIEVED';
  } catch (err) {
    record.error = String(err?.message || err);
    record.outcome = record.assets.length > 0 ? 'RETRIEVED_WITH_ERRORS' : 'FAILED';
  }
  return record;
}

async function runHarness(sources, options) {
  const retrievedAt = new Date().toISOString();
  const results = [];
  const fixtures = [];

  for (const source of sources) {
    const id = source.id || slug(source.retailer || 'source');
    if (!isApprovedSource(source)) {
      results.push({
        source_id: id,
        retailer: source.retailer || id,
        entry_url: source.entry_url || null,
        approval_status: source.approval_status || 'unknown',
        eligible_for_testing: false,
        permission_record: source.permission_record ?? null,
        outcome: 'SKIPPED_BLOCKED',
        blocker: source.blocker || 'Not approved for automated testing in DC2.1.1',
      });
      continue;
    }
    const record = await retrieveSource(source, options.outDir, retrievedAt);
    record.approval_status = 'approved_for_testing';
    record.eligible_for_testing = true;
    record.permission_record = source.permission_record;
    results.push(record);
    if (record.assets.length > 0) {
      fixtures.push({
        source_id: record.source_id,
        retailer: record.retailer,
        fixture_dir: record.fixture_dir,
        asset_count: record.assets.length,
        outcome: record.outcome,
      });
    }
  }

  const summary = {
    sources_total: results.length,
    blocked: results.filter((r) => r.outcome === 'SKIPPED_BLOCKED').length,
    approved: results.filter((r) => r.approval_status === 'approved_for_testing').length,
    retrieved: results.filter((r) => r.outcome === 'RETRIEVED' || r.outcome === 'RETRIEVED_WITH_ERRORS').length,
    failed: results.filter((r) => r.outcome === 'FAILED').length,
    fixtures: fixtures.length,
  };
  const manifest = {
    schema_version: 1,
    harness: 'dc2.1-retrieval-harness',
    generated_at: retrievedAt,
    audit_report: '../dc2.1-source-audit.md',
    summary,
    sources: results,
    fixtures,
  };
  await fs.mkdir(path.dirname(options.manifestPath), { recursive: true });
  await fs.writeFile(options.manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return manifest;
}

// ---------- local self-test ----------

function makeTwoPagePdf() {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=',
  'base64'
);

function startSelfTestServer() {
  return new Promise((resolve) => {
    const requested = [];
    const pdf = makeTwoPagePdf();
    const html = `<!doctype html><html><head>
      <link rel="stylesheet" href="/assets/style.css">
      <script src="/scripts/analytics.js"></script>
    </head><body>
      <img src="/assets/logo.png" alt="store logo">
      <img src="/assets/icon.png" alt="social icon">
      <a href="/about.html">About</a>
      <h1>Test Flyer</h1>
      <a href="/files/flyer.pdf">Download flyer PDF</a>
      <img src="/images/flyer-page-1.png" alt="Flyer page 1">
      <img src="/images/flyer-page-2.png" alt="Flyer page 2">
    </body></html>`;

    const server = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      requested.push(u.pathname);
      const send = (status, type, body) => {
        res.writeHead(status, { 'Content-Type': type });
        res.end(body);
      };
      if (u.pathname === '/robots.txt') return send(200, 'text/plain', 'User-agent: *\nAllow: /\n');
      if (u.pathname === '/flyer-page.html') return send(200, 'text/html; charset=utf-8', html);
      if (u.pathname === '/files/flyer.pdf') return send(200, 'application/pdf', pdf);
      if (u.pathname === '/images/flyer-page-1.png' || u.pathname === '/images/flyer-page-2.png') {
        return send(200, 'image/png', TINY_PNG);
      }
      if (u.pathname.startsWith('/assets/') || u.pathname.startsWith('/scripts/') || u.pathname === '/about.html') {
        return send(200, 'application/octet-stream', 'unrelated');
      }
      return send(404, 'text/plain', 'not found');
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port, requested });
    });
  });
}

async function runSelfTest() {
  const { server, port, requested } = await startSelfTestServer();
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dc21-selftest-'));
  const assert = (cond, msg) => {
    if (!cond) throw new Error(`Self-test failed: ${msg}`);
  };
  try {
    const base = `http://127.0.0.1:${port}`;
    const baseSource = {
      approval_status: 'approved_for_testing',
      eligible_for_testing: true,
      permission_record: 'Local self-test fixture; no external site is used',
      allowed_hosts: [`127.0.0.1:${port}`],
      request_delay_ms: 0,
      flyer_valid_from: '2027-01-01',
      flyer_valid_to: '2027-01-07',
      html: { pdf_link_patterns: ['/files/flyer\\.pdf$'], image_patterns: ['\\.png$'] },
    };
    const good = { ...baseSource, id: 'selftest-good', retailer: 'Harness Self-Test', entry_url: `${base}/flyer-page.html` };
    const bad = { ...baseSource, id: 'selftest-missing', retailer: 'Harness Self-Test Missing', entry_url: `${base}/missing-page.html` };
    const manifest = await runHarness([good, bad], {
      outDir: tmpDir,
      manifestPath: path.join(tmpDir, 'manifest.json'),
    });

    assert(manifest.summary.retrieved === 1, 'expected one retrieved source');
    assert(manifest.summary.failed === 1, 'expected one failed source');
    const ok = manifest.sources.find((s) => s.source_id === 'selftest-good');
    assert(
      ok && ok.outcome === 'RETRIEVED',
      `good source should be RETRIEVED, got ${ok?.outcome}: ${ok?.error || ''} failures=${JSON.stringify(ok?.failures || [])}`
    );
    assert(ok.entry_url === `${base}/flyer-page.html`, 'source URL should be preserved');
    assert(typeof ok.retrieved_at === 'string' && !Number.isNaN(Date.parse(ok.retrieved_at)), 'retrieval date should be preserved');
    assert(ok.flyer_validity.from === '2027-01-01' && ok.flyer_validity.to === '2027-01-07', 'validity dates should be preserved');
    assert(ok.assets.length === 3, `expected 3 assets, got ${ok.assets.length}`);

    const pdf = ok.assets.find((a) => a.kind === 'pdf');
    assert(pdf && pdf.page_count === 2, 'two-page PDF should report page_count 2');
    assert(pdf.pages.length === 2 && new Set(pdf.pages.map((p) => p.ref)).size === 2, 'both PDF page refs should be recorded');
    const imgs = ok.assets.filter((a) => a.kind === 'image');
    assert(imgs.length === 2, 'two page images should be recorded');
    for (const a of ok.assets) await fs.access(path.join(HERE, a.path));

    const missing = manifest.sources.find((s) => s.source_id === 'selftest-missing');
    assert(missing && missing.outcome === 'FAILED' && /HTTP 404/.test(missing.error || ''), 'missing page should report HTTP 404');

    for (const unwanted of ['/assets/logo.png', '/assets/style.css', '/scripts/analytics.js', '/assets/icon.png', '/about.html']) {
      assert(!requested.includes(unwanted), `unrelated asset was requested: ${unwanted}`);
    }
    assert(requested.includes('/files/flyer.pdf'), 'flyer PDF should be requested');
    assert(requested.includes('/images/flyer-page-1.png') && requested.includes('/images/flyer-page-2.png'), 'both page images should be requested');

    console.error('SELF-TEST PASS: HTML discovery, 2-page PDF pages, 2 images, metadata, unrelated-asset exclusion, and clear failure reporting.');
  } finally {
    server.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

async function main() {
  if (opts.selfTest) {
    await runSelfTest();
    return;
  }
  let registry;
  try {
    registry = JSON.parse(await fs.readFile(SOURCES_PATH, 'utf8'));
  } catch (err) {
    console.error(`Could not read ${SOURCES_PATH}: ${err?.message || err}`);
    process.exit(1);
  }
  const all = Array.isArray(registry.sources) ? registry.sources : [];
  if (all.length === 0) {
    console.error('No sources found in sources.json');
    process.exit(1);
  }
  let selected = all;
  if (opts.selectedSources.length > 0) {
    const missing = opts.selectedSources.filter((id) => !all.some((s) => s.id === id));
    if (missing.length > 0) {
      console.error(`Unknown source id(s): ${missing.join(', ')}`);
      process.exit(1);
    }
    selected = all.filter((s) => opts.selectedSources.includes(s.id));
  }

  const manifest = await runHarness(selected, opts);
  console.error(`Manifest written: ${opts.manifestPath}`);
  console.error(
    `Summary: total ${manifest.summary.sources_total}, approved ${manifest.summary.approved}, blocked ${manifest.summary.blocked}, retrieved ${manifest.summary.retrieved}, failed ${manifest.summary.failed}`
  );
  for (const s of manifest.sources) {
    if (s.outcome === 'SKIPPED_BLOCKED') console.error(`  SKIPPED ${s.source_id}: ${s.blocker}`);
    else if (s.outcome === 'FAILED') console.error(`  FAILED ${s.source_id}: ${s.error}`);
    else console.error(`  ${s.outcome} ${s.source_id}: ${s.assets.length} asset(s), ${s.failures.length} failure(s) -> ${s.fixture_dir}`);
  }
  if (manifest.summary.failed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(`Unexpected error: ${err?.message || err}`);
  process.exit(1);
});
