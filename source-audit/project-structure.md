# Grocery Bunny — Project Structure Audit

## Scope and source of truth

- **Recovered source:** `extraction/recovered-source/` — **134 files**, recovered from the authenticated Base44 editor for app `6b35a9394d62370af59e6d7f`.
- **Recovery integrity:** every file was expanded byte-for-byte from the downloaded source bundle to `extraction/b44-recovered-source.json`, with per-file sizes recorded in `extraction/recovered-source-manifest.json`.
- **Not recovered / intentionally excluded:** `node_modules/`, `.env*`, secrets, build output (`dist/`, `.wrangler/`), git metadata, and Base44's generated `src/routeTree.gen.ts`.
- **Not in the recovered tree:** no `package-lock.json` / `pnpm-lock.yaml`, no `public/` folder, no `index.html` (TanStack Start renders the document from `src/routes/__root.jsx`), and no screenshots/live-site extraction under `extraction/extracted-site/`.

## Top-level layout

```text
grocerybunny/ (recovered Base44 app root)
├── .gitignore
├── AGENTS.md                         # Base44/TanStack conventions and security rules
├── CLAUDE.md                         # Points to AGENTS.md
├── README.md                         # Base44 TanStack starter README
├── package.json                      # 70 dependencies, 11 devDependencies, 8 overrides
├── components.json                   # shadcn/ui config (new-york, JSX, no TS)
├── eslint.config.js
├── jsconfig.json                     # "@/*" -> "./src/*"
├── postcss.config.js
├── tailwind.config.js                # Tailwind v3 theme, tokens, animations
├── vite.config.js                    # Base44 + Cloudflare + TanStack Start + React
├── wrangler.jsonc                    # Worker entry src/server.js, nodejs_compat
├── base44/
│   ├── config.jsonc                  # Base44 site build/serve commands
│   └── entities/
│       ├── Deal.jsonc                # 4 entities total; RLS write-locked
│       ├── ScrapeRun.jsonc
│       ├── StoreSource.jsonc
│       └── User.jsonc
├── src/
│   ├── api/
│   │   └── base44Client.js           # Browser Base44 SDK client
│   ├── components/
│   │   ├── auth/                     # 16 unwired Base44 auth/consent components
│   │   ├── ui/                       # 53 shadcn/Base44 UI-kit files
│   │   ├── Bits.jsx                  # Shared presentational primitives
│   │   ├── Brand.jsx                 # BunnyMark, Logo, LeafSprig
│   │   ├── DealCard.jsx              # DealCard + DealRow + TODAY constant
│   │   ├── DefaultCatchBoundary.jsx
│   │   ├── FoodIcon.jsx              # Lucide-backed category icons
│   │   ├── Layout.jsx                # Sidebar/header/mobile-nav/footer chrome
│   │   └── NotFound.jsx
│   ├── data/
│   │   └── grocery.js                # 33 sample deals, 4 stores, 10 categories, etc.
│   ├── hooks/
│   │   ├── use-mobile.jsx            # Unused
│   │   └── use-size.jsx              # Used by responsive image helper
│   ├── lib/
│   │   ├── AuthContext.jsx
│   │   ├── ai.server.js              # Unused Base44 AI gateway adapter
│   │   ├── app-params.js
│   │   ├── auth-middleware.js        # getBase44, requireUser, requireUserRoute, verifyCaller
│   │   ├── authMfa.js                # Auth boilerplate helper
│   │   ├── authMfaFlow.js            # Auth boilerplate helper
│   │   ├── authReturnTo.js
│   │   ├── basket.js                 # matchDeal + estimateBasket
│   │   ├── error-capture.js          # Base44-managed client middleware
│   │   ├── error-capture.server.js   # Base44-managed server reporter
│   │   ├── format.js                 # money, dates, units, currencies
│   │   ├── passwordPolicy.js
│   │   ├── query-client.js
│   │   ├── server-fns.js             # getPipelineStatus, runScrapes, setStoreSource
│   │   ├── settings.js
│   │   ├── useStored.js              # localStorage React hook
│   │   ├── utils.js                  # cn()
│   │   └── scraping/
│   │       ├── adapters.server.js    # Four store adapters + sample feeds + fetch
│   │       ├── normalize.js          # Normalization, match keys, validation
│   │       ├── rules.js              # Pure merge/stale/status/URL rules
│   │       └── runner.server.js      # Locking, upserts, run history, snapshot
│   ├── routes/
│   │   ├── __root.jsx                # HTML shell, fonts, AuthProvider, Layout, Toaster
│   │   ├── index.jsx                 # /
│   │   ├── deals.index.jsx           # /deals
│   │   ├── deals.$dealId.jsx         # /deals/$dealId
│   │   ├── compare.jsx               # /compare
│   │   ├── grocery-list.jsx          # /grocery-list
│   │   ├── seasonal.jsx              # /seasonal
│   │   ├── settings.jsx              # /settings
│   │   ├── stores.jsx                # /stores
│   │   ├── pipeline.jsx              # /pipeline (ssr: false)
│   │   └── api/
│   │       └── public-routes/
│   │           └── scrape/
│   │               └── run.js        # POST /api/public-routes/scrape/run
│   ├── index.css                     # Tokens, themes, base styles
│   ├── router.jsx
│   ├── server.js                     # Base44-managed Worker entry
│   └── start.js                      # Start instance + middleware order
└── tests/
    └── scraping.test.mjs             # 14 node:test cases
```

`src/routeTree.gen.ts` is generated by the TanStack Router plugin on dev/build and is ignored by git; it is therefore correctly absent from the recovered tree.

## File counts

| Group | Files | Notes |
| --- | ---: | --- |
| Root configs/docs | 12 | `.gitignore`, `AGENTS.md`, `CLAUDE.md`, `README.md`, `package.json`, `components.json`, `eslint.config.js`, `jsconfig.json`, `postcss.config.js`, `tailwind.config.js`, `vite.config.js`, `wrangler.jsonc` |
| `base44/` | 5 | `config.jsonc` + 4 entity schemas |
| `src/api/` | 1 | Base44 browser client |
| `src/components/` (custom) | 7 | `Bits`, `Brand`, `DealCard`, `DefaultCatchBoundary`, `FoodIcon`, `Layout`, `NotFound` |
| `src/components/ui/` | 53 | 52 `.jsx` + 1 `.js` (`image-helpers.js`) |
| `src/components/auth/` | 16 | All unwired boilerplate |
| `src/data/` | 1 | `grocery.js` |
| `src/hooks/` | 2 | `use-mobile`, `use-size` |
| `src/lib/` (root) | 17 | Auth, formatting, storage, settings, Base44 middleware/error capture, etc. |
| `src/lib/scraping/` | 4 | Adapters, normalizer, rules, runner |
| `src/routes/` | 11 | 9 page routes + `__root.jsx` + 1 API server route |
| `src/` root | 4 | `index.css`, `router.jsx`, `server.js`, `start.js` |
| `tests/` | 1 | Pure unit tests for scraping normalizer/rules |
| **Total** | **134** | Extensions: 89 `.jsx`, 30 `.js`, 1 `.mjs`, 1 `.css`, 3 `.json`, 6 `.jsonc`, 3 `.md`, 1 `.gitignore` |

The groups partition all 134 files; extension totals are the authoritative sum.

## Original application code vs Base44 starter/boilerplate

**Clearly app-specific and carrying Grocery Bunny behavior:**

- `src/data/grocery.js`
- `src/routes/index.jsx`, `deals.index.jsx`, `deals.$dealId.jsx`, `compare.jsx`, `grocery-list.jsx`, `seasonal.jsx`, `settings.jsx`, `stores.jsx`, `pipeline.jsx`, `api/public-routes/scrape/run.js`, `__root.jsx`
- `src/components/Layout.jsx`, `Brand.jsx`, `Bits.jsx`, `DealCard.jsx`, `FoodIcon.jsx`, `NotFound.jsx`, `DefaultCatchBoundary.jsx`
- `src/lib/basket.js`, `format.js`, `settings.js`, `useStored.js`, `server-fns.js`
- `src/lib/scraping/*`
- `base44/entities/Deal.jsonc`, `ScrapeRun.jsonc`, `StoreSource.jsonc`
- `tests/scraping.test.mjs`
- `src/index.css`, `tailwind.config.js` app theme additions

**Base44/TanStack platform or reusable starter code:**

- `src/api/base44Client.js`, `src/lib/app-params.js`, `src/lib/AuthContext.jsx`, `src/lib/auth-middleware.js`, `src/lib/authMfa.js`, `src/lib/authMfaFlow.js`, `src/lib/authReturnTo.js`, `src/lib/passwordPolicy.js`
- `src/lib/error-capture.js`, `src/lib/error-capture.server.js`, `src/server.js` (explicitly Base44-managed; do not edit in-place)
- `src/components/auth/*` (16 files, not imported by any active route/component)
- `src/components/ui/*` (53 files; only 9 are reachable from the running app)
- `src/hooks/use-mobile.jsx` (unused), `src/hooks/use-size.jsx` (used by the image component)
- `src/lib/ai.server.js` (unused AI gateway helper)
- `base44/entities/User.jsonc`, `base44/config.jsonc`
- `vite.config.js`, `wrangler.jsonc`, `AGENTS.md`, `CLAUDE.md`, `README.md`, `components.json`, `jsconfig.json`, `eslint.config.js`, `postcss.config.js`, `package.json`
- `.gitignore`

## Structural observations for a rebuild

1. **The app is a Base44-hosted TanStack Start app**, not a separate frontend/backend repository. SSR and API execution happen in the Cloudflare Worker configured by `vite.config.js` + `wrangler.jsonc`.
2. **Two disconnected product halves:** the storefront reads only hard-coded sample data in `src/data/grocery.js`; the pipeline writes to Base44 `Deal`/`ScrapeRun`/`StoreSource` records but no storefront route reads them. `pipeline.jsx` explicitly says pointing the weekly deal pages at verified records is the next milestone.
3. **A large amount of unused template surface:** most of the 53-file shadcn UI kit and all 16 auth files are unreachable from the active routes. They still inflate `package.json`, Vite prebundling, and dependency review scope.
4. **No lockfile** is present, so reproducible installs are not possible without generating one.
5. **Auth is not wired:** there are no `/login`, `/register`, `/forgot-password`, `/reset-password`, `/mfa`, `/oauth/consent`, or `_authed` routes, and no active page calls `useAuth()`.
6. **No app-owned static assets:** the hero, seasonal, and empty-state images are remote `media.base44.com` URLs; fonts are loaded from Google Fonts.
7. **No local `.env`/secret material** was recovered or should be recreated from the platform. Base44 build variables (`VITE_BASE44_APP_ID`, `VITE_BASE44_FUNCTIONS_VERSION`, `VITE_BASE44_APP_BASE_URL`) and the `SCRAPE_RUN_TOKEN` secret are host-side configuration.
