# Grocery Bunny — Dependency Audit

## 1. Summary

- `package.json` declares **70 runtime dependencies**, **11 devDependencies**, and **8 `overrides` entries**.
- The app is **plain JavaScript/JSX** (`"type": "module"`); there is no TypeScript dependency or tsconfig (only `jsconfig.json` with `@/*` → `./src/*`).
- **No lockfile** (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`) is in the recovered source, so exact transitive versions are unknown and `npm ci` (as shown in the recovered README) cannot run until a lockfile is generated.
- The active runtime imports a relatively small subset of the declared packages. Most of the shadcn UI kit and all auth boilerplate are unreachable from active routes, and several large template libraries are never imported at all.
- `vite.config.js` automatically puts **every** `package.json` dependency into `optimizeDeps.include` (minus framework/build exclusions), so unused packages still affect dev prebundling.

Method: static import extraction across all `src/**/*.{js,jsx,mjs}` files plus root config/test files, then graph reachability from routes/server/start/router entry points. Dynamic imports via computed paths were not present.

## 2. Runtime classification

### 2.1 Active app dependency chain (reachable from routes, server entry, router)

| Package | Used by (examples) | Purpose / status |
| --- | --- | --- |
| `react` | components/routes/hooks | React 19 runtime (peer/framework also injects). |
| `@tanstack/react-router` | router, all routes/components, error-capture | File-based routing, links, head management. |
| `@tanstack/react-start` | `src/start.js`, `src/server.js`, `server-fns.js`, `pipeline.jsx`, `auth-middleware.js`, `error-capture*.js` | SSR, server functions, middleware, server routes. |
| `@tanstack/react-router-ssr-query` | `src/router.jsx` | SSR Query cache integration. |
| `@tanstack/react-query` | `query-client.js`, `AuthContext.jsx`, `pipeline.jsx` | Per-request QueryClient; pipeline queries/mutations; auth query. |
| `@base44/sdk` | `src/api/base44Client.js`, `app-params.js`, `auth-middleware.js` | Browser/server Base44 clients, token access, request-derived client. |
| `@base44/vite-plugin` | `vite.config.js` | Base44 build/editor/analytics/HMR virtual modules (`base44:document`, `base44:runtime`). |
| `@tanstack/ai-openai` | `src/lib/ai.server.js` | `openaiCompatibleText` on Base44 AI gateway; **helper is imported but unused by any route**. |
| `@radix-ui/react-alert-dialog` | `components/ui/alert-dialog.jsx` | Clear-list confirmation dialog. |
| `@radix-ui/react-slot` | `button.jsx` (transitively used by NotFound/CatchBoundary) | Button `asChild` slot. |
| `@radix-ui/react-switch` | `components/ui/switch.jsx` | Settings toggles. |
| `@radix-ui/react-tooltip` | `components/ui/tooltip.jsx` | Store detail tooltip. |
| `lucide-react` | most active routes/components | Icons. |
| `class-variance-authority` | `button.jsx` | Button variants. |
| `clsx` + `tailwind-merge` | `src/lib/utils.js` → `cn()` | Class composition. |
| `sonner` | `components/ui/sonner.jsx`, toasts in routes | Toast notifications. |
| `next-themes` | `components/ui/sonner.jsx` | `useTheme` for Toaster; **no `ThemeProvider` mounted**, so default/system theme is used. |
| `date-fns` | `src/lib/format.js`, `pipeline.jsx` | Date parsing/formatting. |
| `zod` | `server-fns.js` | Server-function input validation (`~4.6.7`). |
| `tailwindcss`, `tailwindcss-animate`, `autoprefixer`, `postcss` | CSS pipeline/config | Styling. |
| `vite`, `@vitejs/plugin-react`, `@cloudflare/vite-plugin`, `wrangler` | build/dev Worker config | Build, React transform, Cloudflare Worker dev/build, deployment schema. |
| Virtual/platform modules (not npm): `base44:document`, `base44:runtime`, `cloudflare:workers` | `__root.jsx`, scrape route, `error-capture.server.js` | Base44 scripts/secrets and Cloudflare Worker runtime APIs. |

`react-dom` is not directly imported by app code (supplied/used through TanStack Start/React plugin), but is declared for React DOM rendering.

### 2.2 Auth-boilerplate-only packages (not reachable from running app)

These are imported only by `src/components/auth/*` or auth helper code that no route mounts:

- `input-otp` — OTP input in `MfaParts.jsx`, `RegisterPage.jsx`, `ui/input-otp.jsx`.
- `@radix-ui/react-dialog` — via `ui/dialog.jsx`/`ui/sheet.jsx`, pulled in by `ui/command.jsx` from `MfaParts`.
- `@radix-ui/react-popover` — `ui/popover.jsx` from `MfaParts`.
- `@radix-ui/react-label` — `ui/label.jsx` from auth forms and `ui/form.jsx`.
- `@radix-ui/react-slot` — also used by `ui/command.jsx`/auth buttons, but already active via `button.jsx`.
- `cmdk` — `ui/command.jsx` from `MfaParts`.
- `react-day-picker` — only via unused `ui/calendar.jsx`.
- All auth UI files themselves are local source, not packages.

### 2.3 Package present only for unused UI kit or helper modules

These are statically imported somewhere in `src/`, but only by unreachable files (mostly the unused shadcn kit, unused app hooks, or `ai.server.js`), so a clean rebuild of current features would not need them unless reusing that kit:

- All other Radix packages: `@radix-ui/react-accordion`, `-aspect-ratio`, `-avatar`, `-checkbox`, `-collapsible`, `-context-menu`, `-dropdown-menu`, `-hover-card`, `-menubar`, `-navigation-menu`, `-progress`, `-radio-group`, `-scroll-area`, `-select`, `-separator`, `-slider`, `-tabs`, `-toast`, `-toggle`, `-toggle-group`.
- `embla-carousel-react` (carousel), `recharts` (chart), `react-hook-form` + `@hookform/resolvers` (form; resolver not imported anywhere), `react-resizable-panels` (resizable), `vaul` (drawer), `input-otp` (auth only).
- `@tanstack/ai-openai` is reachable in the graph only through `ai.server.js`, which no route calls.

### 2.4 Declared but never statically imported anywhere

`@hello-pangea/dnd`, `@hookform/resolvers`, `@stripe/react-stripe-js`, `@stripe/stripe-js`, `@tanstack/ai`, `@tanstack/ai-react`, `canvas-confetti`, `framer-motion`, `html2canvas`, `jspdf`, `lodash`, `moment`, `react-hot-toast`, `react-leaflet`, `react-markdown`, `react-quill-new`, `three`, plus build tools invoked only via CLI (`autoprefixer`, `postcss`, `eslint`, `wrangler` are referenced by config/scripts rather than imported as modules in source; `react-dom` is supplied implicitly). Several overlap with packages reachable only from dead code above.

Notable redundancy/legacy signals:

- Both `sonner` (active) and `react-hot-toast` (unused).
- Both `date-fns` (active) and `moment` (unused).
- Large unused libraries: `three`, `react-leaflet`, `recharts`, `jspdf`, `html2canvas`, `react-quill-new`, `react-markdown`, `framer-motion`, `@hello-pangea/dnd`, Stripe SDKs, `canvas-confetti`, `lodash`.
- AI stack is half-wired: `@tanstack/ai` and `@tanstack/ai-react` unused; `@tanstack/ai-openai` only through unused `ai.server.js`.

## 3. Build, lint, test, and config dependencies

| Area | Packages / tools | Notes |
| --- | --- | --- |
| Dev server/build | `vite ~8.2.6`, `@vitejs/plugin-react ^6.0.5`, `@cloudflare/vite-plugin ^1.54.6`, `wrangler ^4.130.0`, `@tanstack/react-start`, `@base44/vite-plugin` | Vite runs server code in `workerd`; `wrangler.jsonc` main `src/server.js`, compatibility date `2026-09-01`, `nodejs_compat`. Plugin order is documented as required: `base44()` → `cloudflare()` → `tanstackStart()` → `react()`. |
| CSS | `tailwindcss ^3.4.17`, `tailwindcss-animate ^1.0.7`, `postcss ^8.5.3`, `autoprefixer ^10.4.20` | Tailwind content globs still include `./index.html` even though none exists, plus `src/**/*.{ts,tsx,js,jsx}`. |
| Lint | `eslint ^9.19.0`, `@eslint/js ^9.19.0`, `eslint-plugin-react-hooks ^5.0.0`, `globals ^15.14.0` | Flat config ignores `src/components/ui/**` and generated route tree; only `rules-of-hooks` error + `no-unused-vars` warn. |
| Test | Built-in `node:test` / `node:assert` (`node --test tests/scraping.test.mjs`) | No test framework dependency; 14 pure-function tests. |
| Runtime constraints | `wrangler`/Cloudflare plugin imply Workerd-compatible server code | `src/lib/error-capture.server.js` imports `cloudflare:workers` (`env`, `waitUntil`); feed fetching uses global `fetch`; no Node-only runtime modules in server app code beyond `node:fs` in `vite.config.js`. |

### Scripts

```json
"dev": "vite dev",
"build": "vite build",
"lint": "eslint . --quiet",
"lint:fix": "eslint . --fix",
"test": "node --test tests/scraping.test.mjs",
"preview": "vite preview"
```

Base44's README recommends `npm ci`, `base44 login/link`, and `base44 dev` / `base44 deploy` rather than npm scripts for platform tasks. Without a lockfile, `npm ci` fails; `npm install` would resolve latest semver ranges and may drift.

## 4. Overrides and supply-chain notes

`package.json` contains 8 override blocks, presumably template/platform security pins:

- `undici: 7.30.1`
- `sharp: 0.35.5`
- `eslint` → `cross-spawn@<7.1.1: 7.1.1`
- `jspdf` → `dompurify@<3.5.0: 3.5.0`
- `@base44/sdk` → `axios@<1.22.0: 1.22.0`
- `engine.io-client`, `@cloudflare/vite-plugin`, `miniflare` → `ws@<=8.23.0: 8.23.0`

Observations:

- Several overrides target packages that are not directly used by active features (`jspdf`, `engine.io-client`, `miniflare`, partly `ws` via Cloudflare plugin). Keeping them increases transitive graph surface; a rebuild should regenerate overrides based on its actual dependencies and lockfile.
- No vulnerability scan output is available in the recovered source; do not infer specific CVEs from versions alone. The broad dependency surface and stale template packages warrant `npm audit`/SCA after installing with a fresh lockfile.
- Using caret/tilde ranges without a lockfile makes installs non-deterministic.

## 5. Dependency risks and cleanup recommendations for rebuild

1. **Generate and commit a lockfile**, and replace the README's `npm ci` guidance with a matching install flow. Pin direct dependencies deliberately.
2. **Prune to the active set.** For the current storefront + pipeline, the essential client stack is React, TanStack Router/Start/Query + SSR Query, Base44 (or replacements), Lucide, Radix alert-dialog/switch/tooltip/slot, Sonner, CVA, clsx, tailwind-merge, date-fns, zod, Tailwind toolchain, Vite, Cloudflare plugin, Wrangler.
3. **Delete unused UI-kit/auth files and their packages** unless the rebuild will deliberately keep shadcn components; if keeping shadcn, retain only the components actually used.
4. **Decide on AI and auth features explicitly.** Either remove `@tanstack/ai*`, `input-otp`, and auth-only packages, or wire and secure them.
5. **Remove duplicate libraries** (`react-hot-toast` vs `sonner`; `moment` vs `date-fns`).
6. **Replace Base44-specific dependencies** (`@base44/sdk`, `@base44/vite-plugin`, virtual modules and managed files) — see `base44-dependencies.md` for the complete replacement matrix.
7. **Reassess plugin ordering/build config** only after choosing the new hosting target; on Cloudflare Workers keep `@cloudflare/vite-plugin` + `wrangler.jsonc` and ensure server code stays Workerd-compatible. If leaving Base44, the Vite prebundle list no longer needs to include every unused dependency.
