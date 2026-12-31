# Grocery Bunny — Route Inventory

## 1. Route table

| Path | Source file | Type | Rendering | Auth / authorization | Primary data source |
| --- | --- | --- | --- | --- | --- |
| `/` | `src/routes/index.jsx` | Page | SSR default | None | Static `src/data/grocery.js` + localStorage |
| `/deals` | `src/routes/deals.index.jsx` | Page | SSR default | None | Static `DEALS` + localStorage stores/settings |
| `/deals/$dealId` | `src/routes/deals.$dealId.jsx` | Page | SSR default | None | Static `DEALS` + localStorage list/recent/settings |
| `/compare` | `src/routes/compare.jsx` | Page | SSR default | None | Static `COMPARE_ITEMS`/`STORES` + localStorage list/stores/settings |
| `/grocery-list` | `src/routes/grocery-list.jsx` | Page | SSR default | None | Static `INITIAL_LIST`/`CATEGORIES` + localStorage list/settings |
| `/seasonal` | `src/routes/seasonal.jsx` | Page | SSR default | None | Static `DEALS`/`SEASONAL` + settings |
| `/settings` | `src/routes/settings.jsx` | Page | SSR default | None | localStorage settings/stores + static metadata |
| `/stores` | `src/routes/stores.jsx` | Page | SSR default | None | localStorage stores |
| `/pipeline` | `src/routes/pipeline.jsx` | Page | `ssr: false` (client-only) | **None** (but calls service-role server functions) | Base44 `StoreSource`, `ScrapeRun`, `Deal` via `getPipelineStatus` |
| `/api/public-routes/scrape/run` | `src/routes/api/public-routes/scrape/run.js` | Server route | Worker handler (POST only) | Shared secret header `x-scrape-token` vs Base44 secret `SCRAPE_RUN_TOKEN`; fails closed if unset | Base44 entities via `runAllScrapes(asServiceRole)` |

No other page or API routes exist in the recovered route tree. In particular there are **no** routes for `/login`, `/register`, `/forgot-password`, `/reset-password`, `/mfa`, `/oauth/consent`, or any `_authed` path. Unknown URLs use the root `notFoundComponent` (`NotFound.jsx`) with HTTP/TanStack not-found semantics.

## 2. Page route details

### `/` — Home (`src/routes/index.jsx`)

- **Head:** title "Grocery Bunny — weekly grocery deals for the family table".
- **State:** `settings` (`useSettings`); `selected` stores (`gb.stores.v1`); `list` (`gb.list.v1`); `recent` (`gb.recent.v1`).
- **Derived behavior:**
  - Active deals = `DEALS` where `expiresOn >= TODAY`.
  - Hero: greeting, headline, copy, CTAs to `/deals` and `/grocery-list`, stats (selected stores count, active deals count, estimated savings from compare rows), hero image (`HERO_IMAGE`).
  - Prominent sample-data disclaimer.
  - "Your stores" cards for selected stores with link to `/stores`, or empty prompt.
  - Featured deals ("This week's ads"): active `featured` deals, max 4, `DealCard`.
  - Garden Picks: active `gardenPick` deals, max 6, `DealCard`.
  - Seasonal promo card linking to `/seasonal` with image and date range.
  - Grocery-list progress card: checked/total, first four item names, basket estimate via `estimateBasket(list)`, link to `/grocery-list`.
  - Estimated savings card (hidden when `settings.showSavings` false): sum of max-min compare prices across selected stores for `COMPARE_ITEMS`, link to `/compare`.
  - Price comparison preview: up to 3 `COMPARE_ITEMS` rows with prices for selected stores, lowest highlighted.
  - "Shop by category": 9 non-holiday categories, each links to `/deals?category=<id>` with active deal count.
  - Recently viewed deals (up to 4) from `gb.recent.v1`; empty state otherwise.
  - Quick actions (4 cards from `QUICK_ACTIONS`).
  - Closing CTA panel linking to `/stores` and `/settings`.
- **Issues/notes:** Estimated savings uses static compare prices (not deal catalog); store selection filters deals and compare rows; no API/DB reads.

### `/deals` — Weekly Deals (`src/routes/deals.index.jsx`)

- **Head:** title "Weekly Deals — Grocery Bunny".
- **Search params:** `validateSearch` accepts string `search` and `category`; both optional. Layout header search navigates here with `search`; home category cards and detail "See all" pass `category`.
- **State:** query initialized from `search`; category initialized from `category` (default `"all"`); `storeFilter` (`"all"` or selected store id); `maxPrice` (0.5–15, default 15); `sort` (`price-asc` default, `discount-desc`, `newest` = ending soonest, `alpha`); `showExpired` false.
- **Filtering/sorting:**
  - Deal must belong to a selected store.
  - Expired deals excluded unless `showExpired`.
  - Category/store filter, `sale <= maxPrice`, and case-insensitive substring on `"${name} ${brand}"`.
  - Sort: lowest sale price; largest `original / sale` ratio; earliest `expiresOn`; alphabetical name.
- **UI:** disabled previous/next week controls (static "Dec 31 – Jan 6" label), search input/clear, category pill list, store select (selected stores only), price slider, sort select, include-expired toggle, result count, clear filters, empty states (no selected stores vs no matching deals), deal grid (3 cols xl), "Take it to your list" link, sample-data disclaimer.
- **Notes:** search/category route params only initialize state; changing filters does not update the URL. No pagination; all matching static deals rendered.

### `/deals/$dealId` — Deal Detail (`src/routes/deals.$dealId.jsx`)

- **Head:** `head: () => ({ meta: [{ title: "Deal details — Grocery Bunny" }] })` (static regardless of deal).
- **Params:** `dealId`, matched against static `DEALS` by `id`.
- **State:** `items` (`gb.list.v1`), `recent` (`gb.recent.v1`), `added` local boolean.
- **Behavior:**
  - If no matching deal: empty state "This deal has left the shelf" with link back to `/deals`.
  - On mount/deal change: prepends deal id to recent list, dedupes, keeps max 6.
  - Displays icon tile (not image), badge/expired badge, brand, name, store card, category pill, size, sale/original price, discount %, unit price, savings callout, conditions, valid-until date, description, store detail card, compare CTA, related deals (same category, excluding current, active, max 3).
  - "Add to grocery list": disabled if expired; checks exact name (case-insensitive) against existing list; if present shows "already on list" toast; else appends `{id: d-<dealId>-<n>, name, category, qty: 1, checked: false, custom: false}` and success toast.
- **Issues/notes:** recently-viewed effect writes localStorage on mount; duplicate deal names across stores would collide in "already on list" check. No loading/error state for missing static data.

### `/compare` — Price Comparison (`src/routes/compare.jsx`)

- **Head:** title "Price Comparison — Grocery Bunny".
- **State:** `selected` stores (`gb.stores.v1`); `onlyList` local toggle; `list` (`gb.list.v1`); `settings`.
- **Behavior:**
  - Store toggles for all 4 stores (updates same `gb.stores.v1` used elsewhere).
  - "Only items on my list" filters `COMPARE_ITEMS` by shared words >3 characters between item name and any list item name.
  - Rows only include items with at least one selected-store price; computes min/max/spread; totals per store across included rows; best basket total; potential savings sum of max-min.
  - Table: sticky item column, selected store columns with logo/status badge, lowest/highest highlighting (subject to `settings.highlightLowest`), spread; footer totals with "Best basket"/"One-store shop".
  - Empty state if no stores selected; savings card; "Cheapest single store" ranking list; info note that package sizes differ; link back to `/grocery-list`.
  - Displays "Prices shown are sample data for the design."
- **Notes:** comparator data is a separate hard-coded `COMPARE_ITEMS` list (10 items) not derived from `DEALS` or Base44 `Deal`; item matching for "only list" is heuristic word overlap.

### `/grocery-list` — Grocery List (`src/routes/grocery-list.jsx`)

- **Head:** title "Grocery List — Grocery Bunny".
- **State:** `items` (`gb.list.v1`, `INITIAL_LIST` default, plus `loaded` flag); open category map (all open initially); draft name/category; inline edit state; simulated save status.
- **Behavior:**
  - Add custom item (`id: c-<timestamp>`, category selected, qty 1, checked false, custom true) with success toast.
  - Group by `CATEGORIES` (holiday included), show done/total; category header checkbox toggles all category items; collapsible sections.
  - Per item: check toggle, inline rename (Enter save, Escape cancel), qty minus/plus (min 1), edit button, remove button.
  - Clear list via `AlertDialog` confirmation, then success toast.
  - Summary aside: checked/total, progress bar, `estimateBasket(items)` at sample prices, custom item count, category count, simulated "Saving your list..." → "Saved on this device" after 700 ms, info note, links to `/compare`.
- **Notes:** localStorage only; "saving" indicator is cosmetic (localStorage writes synchronously in `useStored` effect). Totals only count items whose normalized name matches a static `DEALS` name via exact/contains heuristic.

### `/seasonal` — Seasonal Picks (`src/routes/seasonal.jsx`)

- **Head:** title "Seasonal Picks — Grocery Bunny".
- **State:** `settings` only.
- **Behavior:**
  - Uses `SEASONAL` metadata and `SEASONAL_IMAGE` hero banner; shows season, title, blurb, period, active seasonal deal count.
  - Seasonal collection cards (4: citrus, roots, greens, baking) and holiday cards (New Year's Eve, Winter Comfort).
  - Featured deal from `SEASONAL.featuredId` (`mandarins`) with description, store, size/unit price, price, badge, link to detail.
  - Active seasonal deals (`deal.seasonal && expiresOn >= TODAY`) as `DealCard` grid or empty state.
  - Active holiday deals (`deal.holiday && expiresOn >= TODAY`) as `DealCard` grid if any.
  - Sample-data disclaimer.
- **Notes:** Unlike `/deals` and Home, seasonal/holiday deals are **not filtered by selected stores**; all active seasonal deals appear regardless of `gb.stores.v1`. Uses shared `TODAY` from `DealCard` (not `grocery.js`).

### `/settings` — Settings (`src/routes/settings.jsx`)

- **Head:** title "Settings — Grocery Bunny".
- **State:** `settings` + `update` (`useSettings`), selected stores (`gb.stores.v1`, read-only here).
- **Sections:**
  - Theme selector: Garden, Butter, Blush (swatches; updates `settings.theme`).
  - "Markets in your basket": lists all stores with selected styling, status badge, "Edit" link to `/stores`, count selected.
  - "How prices are shown": three switches — `highlightLowest`, `showUnit`, `showSavings`; currency select from `CURRENCIES` (USD/EUR/GBP/CAD with fixed sample rates); unit select from `UNIT_OPTIONS` (lb/oz/g/kg); note about approximate sample conversion rates.
  - "Data refresh status": static "Last refreshed today, 6:12 AM" and per-store sample status badges (not connected to pipeline/API).
  - Brand/about card with `Logo`, hero image, first six categories.
  - "How it works" 4-step list.
  - Data attribution/disclaimer and bunny mark.
- **Notes:** no account/profile section; no country/locale; theme application happens in an effect after local settings load.

### `/stores` — Store Selection (`src/routes/stores.jsx`)

- **Head:** title "Store Selection — Grocery Bunny".
- **State:** selected stores (`gb.stores.v1`).
- **Behavior:**
  - Header shows selected count.
  - Grid of 4 stores with monogram logo, name, note, status badge, selected pill, info tooltip with store detail, checkbox toggle to add/remove.
  - "Add another store" card shows toast "More Illinois markets are coming soon."
  - Empty state if none selected (`BUNNY_EMPTY_IMAGE`, link to `/deals`).
  - Note that selection is saved on this device and applies to deals/list/comparison, plus CTA to `/deals`.
- **Notes:** adding/removing updates shared localStorage immediately; no server persistence.

### `/pipeline` — Deal Pipeline (`src/routes/pipeline.jsx`)

- **Rendering:** `ssr: false`; client-only page.
- **Head:** title "Deal pipeline — Grocery Bunny".
- **Data:** TanStack Query key `["pipeline"]` → `getPipelineStatus()` server fn; mutations `runScrapes({data:{storeId?}})` and `setStoreSource({data:{storeId, kind, feedUrl}})` via `useServerFn`.
- **Behavior:**
  - Header with "Run all stores" button; summary tiles: active deals, records stored, sources configured (x/4), stale active count (7+ days).
  - Error banner with retry if status query fails; loading skeletons.
  - Per-store cards (`StoreCard`): store name, source label (sample feed / permitted feed URL / no source) and truncated URL, latest run status pill, Active/Stored/Last run stats, last message, "Run scrape" button (per store), "Use sample feed", "Turn off" (when configured), URL input + "Save source" button.
  - "How a run works" six-step explanatory list (Collect, Extract, Normalize, Validate, Save, Serve) and assurance note about failed/empty runs.
  - Run history table (last 30): finished time, store, status, retrieved/valid/rejected/saved, message.
  - Scheduled runs documentation: POST `/api/public-routes/scrape/run`, header `x-scrape-token: <your run token>`, note that lock skips concurrent runs and expires after 3 minutes; notes that scheduler cannot call until published.
  - "Deal states and freshness" explanation (Active/Expired/Unverified/Unavailable) and explicit statement that weekly deal pages still read the curated sample catalog and pointing them at verified records is the next milestone.
- **Issues/notes:**
  - No authentication or admin check; any visitor can open, read pipeline data, run scrapes, or change sources.
  - `RUN_STATUS` includes `skipped`, but the `ScrapeRun` entity schema does not allow that value.
  - "Sources configured" count uses `source && source.kind !== "none"`.
  - Query invalidation after mutations refreshes the snapshot.

## 3. API route detail

### `POST /api/public-routes/scrape/run` (`src/routes/api/public-routes/scrape/run.js`)

- **Framework:** TanStack Start server route via `createFileRoute("/api/public-routes/scrape/run")` with `server.middleware` and `server.handlers.POST`.
- **Public reachability:** placed under `api/public-routes/`, the prefix intended to remain reachable even when the Base44 app is Private.
- **Auth:** `verifyCaller(verifyRunToken)`; reads Base44 runtime secret `SCRAPE_RUN_TOKEN` (`import { secrets } from "base44:runtime"`). Missing secret or mismatched `x-scrape-token` → 401 `{error:"Unauthorized"}`. Comparison is a manual constant-time loop for equal lengths.
- **Handler:** calls `runAllScrapes(context.getBase44().asServiceRole)` and returns JSON `{ runs: [{store_id, status, retrieved, valid, rejected, created, updated, expired}] }`. Excludes messages and source URLs.
- **Side effects:** sequential scrape of all four stores; creates/updates/expires/unverifies `Deal` rows and creates `ScrapeRun` rows. No request body parsing or additional input.
- **Notes:** `verifyCaller` runs as request middleware after the global error-capture and Base44 request middleware; request context has `getBase44`. If `runStoreScrape` throws while recording a run (e.g. skipped status schema issue or DB outage), the route will return an unhandled 5xx captured by Base44 error reporting.

## 4. Navigation / URL map

- Sidebar: Home `/`, Weekly Deals `/deals`, Grocery List `/grocery-list`, Price Comparison `/compare`, Seasonal Picks `/seasonal`, Settings `/settings`; "Your stores" `/stores`.
- Header: search submits to `/deals?search=...`; settings icon `/settings`; mobile logo `/`.
- Mobile bottom nav: Home, Weekly Deals, Grocery List, Price Comparison, Seasonal Picks.
- Footer: Weekly Deals, Seasonal Picks, Price Comparison, Grocery List, Store Selection, Settings, Deal pipeline `/pipeline`.
- In-page links: category cards → `/deals?category=<id>`; deals/detail → `/deals/$dealId`; list/compare cross-links.
