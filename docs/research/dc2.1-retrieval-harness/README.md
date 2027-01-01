# DC2.1 Retrieval Harness

A small, test-only retrieval harness for DC2.1 real flyer validation. It can retrieve approved flyer PDFs or page images from public source pages and save them as predictable fixtures with a manifest.

This harness is **not** connected to the Grocery Bunny app, database, or production pipeline. It does not render PDFs to images, run OCR, or call vision models.

## Current status (2027-01-01)

No source is approved for automated retrieval. The DC2.1.1 audit classified:

- Mariano's — requires written Kroger permission.
- Garden Fresh Market — public PDF is retrievable, but requires written permission because its terms restrict crawlers/data extraction and scope over the flyer page is unclear.
- Jewel-Osco — requires written Albertsons permission.
- Sam's Club — excluded (bot challenge, membership-only Instant Savings, restrictive terms).

Therefore `sources.json` marks all four as blocked, and `node retrieve.mjs` sends **no network requests** to retailer sites. It writes a manifest that records each blocker.

## Files

| File | Purpose |
| --- | --- |
| `retrieve.mjs` | The harness. Node 22.9+ built-in modules only. No `npm install`. |
| `sources.json` | Source registry and approval state. Only approved sources can be fetched. |
| `manifest.json` | Generated source and fixture manifest for the latest run. |
| `fixtures/` | Retrieved files when a source is approved. Not created until a fetch succeeds. Gitignored. |

## Commands

Run from this folder (`docs/research/dc2.1-retrieval-harness`).

### Local self-test (no external network)

```bash
node retrieve.mjs --self-test
```

The self-test starts a local server on `127.0.0.1` and checks:

- HTML page discovery of a PDF link and two page images.
- 2-page PDF page counting and page references.
- Source URL, retrieval date, retailer, and validity dates in the manifest.
- Unrelated logo, icon, CSS, and JS assets are not requested or saved.
- A missing URL produces a clear `HTTP 404` failure while the other source still succeeds.

Expected output ends with: `SELF-TEST PASS`.

### Current registry run

```bash
node retrieve.mjs
```

With no approved sources, this writes `manifest.json` with 4 blocked sources, 0 approved, 0 retrieved, 0 failed. It makes no network requests to retailer pages.

### Target one source

```bash
node retrieve.mjs --source garden-fresh
```

A blocked source is still skipped and recorded. It will fetch only after it is properly approved in `sources.json`.

### Other options

```bash
node retrieve.mjs --out <fixture-dir> --manifest <manifest-file>
node retrieve.mjs --help
```

## Fixture layout and manifest

For each retrieved source, files are saved under:

```
fixtures/<source-id>/<retrieval-date-YYYY-MM-DD>/<NN>-<original-filename>
```

Example: `fixtures/garden-fresh/2027-01-01/01-Garden_Fresh_177159-pl2n.pdf`

`<NN>` is the discovery order. Every saved file gets a manifest entry with:

- `kind`: `pdf` or `image`
- `source_url`: the asset URL that was requested
- `final_url`: the URL after redirects
- `path`: path relative to this harness folder
- `filename`, `bytes`, `content_type`, `http_status`, `sha256`
- for PDFs: `page_count` and `pages` (`[{ "page": 1, "ref": "01-file.pdf#page=1" }, ...]`)

Each source record also stores:

- `retailer`
- `entry_url` (original source page URL)
- `retrieved_at` (ISO timestamp)
- `flyer_validity`: `{ from, to, source }` from the approved source config
- `fixture_dir`
- `assets`, `failures`, `outcome`

Outcomes:

| Outcome | Meaning |
| --- | --- |
| `SKIPPED_BLOCKED` | Not approved, or missing approval status/permission record. No network request. |
| `RETRIEVED` | Entry page and every discovered flyer asset succeeded. |
| `RETRIEVED_WITH_ERRORS` | Some assets succeeded; at least one failed or was questionable. Details are in `failures`. |
| `FAILED` | Entry page could not be fetched, or no flyer assets were saved. `error` explains why. |

## Adding an approved source

Do this only after written permission exists from the DC2.1.1 process. Keep the written permission record reference in `permission_record`.

For a source whose entry URL is an HTML page that links a PDF or page images, add an entry like this to `sources.json`:

```json
{
  "id": "example-retailer",
  "retailer": "Example Market",
  "entry_url": "https://www.example.com/weekly-flyer",
  "observed_format": "HTML page linking a PDF and page images",
  "approval_status": "approved_for_testing",
  "eligible_for_testing": true,
  "blocker": null,
  "permission_record": "Written permission from Example Market dated 2027-01-02; contact and scope recorded in project files",
  "allowed_hosts": ["www.example.com", "cdn.example.com"],
  "request_delay_ms": 1500,
  "max_assets": 50,
  "flyer_valid_from": "2027-01-01",
  "flyer_valid_to": "2027-01-07",
  "html": {
    "pdf_link_patterns": ["/flyers/.*\\.pdf$"],
    "image_patterns": ["/flyers/page-\\d+\\.(jpe?g|png|webp)$"]
  }
}
```

Rules and notes:

- `approval_status` must be `approved_for_testing`, `eligible_for_testing` must be `true`, and `permission_record` must be non-empty. Otherwise the source is skipped.
- If `entry_url` returns a PDF or image directly, `allowed_hosts` is enough; `html` patterns are not needed.
- If `entry_url` returns HTML, both `pdf_link_patterns` and `image_patterns` control what is fetched. **Do not use broad patterns like `.*`**; match only the flyer files.
- `allowed_hosts` must include the CDN host if the site redirects to one. Any redirect outside `allowed_hosts` fails the request.
- `request_delay_ms` is the minimum wait between requests to one host. Robots `Crawl-delay` wins if larger. Default is 1000 ms.
- `flyer_valid_from` and `flyer_valid_to` are recorded in the manifest. Set them from the flyer or the permission record; leave null if unknown.
- `max_assets` caps discovery. If more assets than the cap are found, the source fails clearly and downloads nothing.

## Safeguards and boundaries

- **Approval gate:** no fetch occurs unless the registry approval fields are valid.
- **No login or bypass:** no cookies, accounts, headless browser, CAPTCHA solving, or anti-bot bypass.
- **Robots.txt:** checked before each request; disallowed paths fail. Robots is not treated as permission.
- **Allowed hosts and URL patterns:** only matching PDF/image URLs on listed hosts are requested.
- **Unrelated assets skipped:** logos, icons, sprites, favicons, fonts, CSS, JS, analytics, and social links are never downloaded.
- **Polite pacing:** waits between requests to the same host.
- **No silent omissions:** each discovered PDF or image gets a manifest entry; failed assets are listed in `failures`; PDF pages are listed individually when the page count can be read; unreadable page counts add a warning and a failure.
- **Failure reporting:** HTTP errors, unsupported content types, robots blocks, host violations, and timeouts are stored in the source record and printed to the console.
- **No unofficial sources:** only URLs in `sources.json` are used. No third-party mirrors, Flipp copies, or cached copies.
- **No dependencies:** Node built-ins only.
- **Test-only:** no application, database, schema, deployment, or production code references this harness.

## Limits

- JavaScript-rendered flyer pages (for example interactive viewers) are not rendered. The harness reads HTML and linked PDFs/images; it cannot see links created only by browser JavaScript. Do not bypass that with browser automation unless a later task explicitly approves it.
- PDF page count uses a lightweight object scan. PDFs with compressed object streams may need a stronger parser later; the harness records `page_count: null` and a failure instead of guessing.
- PDF pages are referenced in the manifest; they are **not** rendered to PNG by this harness.
- Flyer validity dates come from the source config. The harness does not OCR PDFs to read dates.
- The robots parser handles common `User-agent`, `Allow`, `Disallow`, and `Crawl-delay` rules; it is not a full standards implementation.
- Fixtures are saved locally only. Review permission terms before committing any retrieved flyer files. The `fixtures/` folder is gitignored by default.
