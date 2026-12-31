# Grocery Bunny — Component Inventory

## 1. Summary

| Category | Count | Active in running app | Notes |
| --- | ---: | ---: | --- |
| App-specific components (`src/components/*.jsx`) | 7 | 7 | Layout, Brand, Bits, DealCard, FoodIcon, NotFound, DefaultCatchBoundary |
| shadcn/Base44 UI kit (`src/components/ui/*`) | 53 | 9 | 9 files reachable from active routes; 6 auth-only; 38 unused |
| Auth components (`src/components/auth/*`) | 16 | 0 | Complete Base44 auth/MFA/MCP-consent boilerplate, not imported by any route |
| Hooks (`src/hooks/*`) | 2 | 1 | `use-size` used by responsive image; `use-mobile` unused |

"Active" means reachable from `src/routes/**`, `src/start.js`, `src/server.js`, or `src/router.jsx` through imports. Most UI-kit and all auth components are dead code in the current runtime.

## 2. App-specific components (`src/components/`)

### `Layout.jsx` — application chrome

- **Exports:** default `Layout({ children })`.
- **Used by:** `src/routes/__root.jsx` (wraps every route including `/pipeline`).
- **Behavior:**
  - Fixed desktop sidebar (`w-[264px]`, hidden below `lg`) with `Logo`, nav links to `/`, `/deals`, `/grocery-list`, `/compare`, `/seasonal`, `/settings`, a "Your stores" card linking to `/stores`, and a leaf sprig footer note.
  - Sticky top header with mobile bunny mark, page title derived from pathname (`TITLES` map + `/deals/*` → "Deal Details"), desktop search form that navigates to `/deals?search=...`, mobile search icon, settings shortcut.
  - Mobile fixed bottom navigation with first five primary links.
  - Four-column footer with logo, explore/kitchen links, sample-data disclaimer, `/pipeline` link, and a 2027 copyright line.
  - Calls `useSettings()` at top level (likely to ensure theme effect runs on every page).
- **Observations:** No sign-in/account controls, no admin indicator. `/pipeline` is only linked in the footer; `/stores` is linked in sidebar/footer/settings.

### `Brand.jsx` — brand marks

- **Exports:** `BunnyMark`, `Logo`, `LeafSprig`.
- **`BunnyMark`:** inline SVG (40×40 viewBox) garden bunny face using theme CSS variables (`--forest`, `--cream`, `--strawberry`, `--sage`); accepts `className` (default `h-9 w-9`); `aria-hidden`.
- **`Logo`:** BunnyMark + "Grocery Bunny" wordmark and optional "deals from the garden" tagline; props `className`, `compact`, `dark`.
- **`LeafSprig`:** decorative inline SVG botanical sprig; used in sidebar.
- **Used by:** `Layout`, `index.jsx` (hero badge), `settings.jsx`, `NotFound` does not use it.

### `Bits.jsx` — shared presentational primitives

| Export | Props | Behavior / dependencies |
| --- | --- | --- |
| `EMPTY_IMAGE` | constant | Remote `media.base44.com` generated image URL. |
| `SectionHeading` | `eyebrow`, `title`, `description`, `action`, `className` | Consistent heading block with Caveat eyebrow and Fraunces title. |
| `BotanicalDivider` | `className`, `dense` | Decorative divider with inline leaf/berry SVG. |
| `StoreLogo` | `store`, `size` (`xs`/`sm`/`md`/`lg`), `className` | Colored rounded square with store `monogram`; falls back to `?`/forest. |
| `StatusBadge` | `status` (`available`/`updating`/`unavailable`), `className` | Pill with dot; used on stores/compare/settings. |
| `DiscountBadge` | `children`, `tone` (`strawberry`/`carrot`/`butter`/`forest`/`sage`), `className` | Uppercase pill badge. |
| `EmptyState` | `title`, `description`, `action`, `image = EMPTY_IMAGE`, `compact` | Dashed card with `ui/image` illustration; used in deals, detail, list, stores, seasonal. |
| `PrimaryLink` | `to`, `params`, `children`, `className` | Forest pill link (TanStack `Link`). |
| `SecondaryLink` | `to`, `params`, `children`, `className` | Outlined pill link. |

- **Used by:** most storefront routes.

### `DealCard.jsx` — deal card and compact row

- **Exports:** default `DealCard`, named `DealRow`, and `export const TODAY = "2026-12-31"` (duplicate of `TODAY` in `src/data/grocery.js`).
- **`DealCard` props:** `deal`, `currency = "USD"`, `unitPref = "lb"`, `showUnit = true`.
  - Card links to `/deals/$dealId`.
  - Uses category `tint` and `FoodIcon` for hero area (no per-deal images).
  - Shows expired state (`deal.expiresOn < TODAY`), badge, brand, name, store logo/name, sale/original price, size label, optional unit price, expiry prompt ("Ended" / "Ends ..." within 2 days / "Through ..."), and "View deal" link.
  - Uses `money`, `unitPriceLabel`, `shortDate`, `sizeLabel`, `discount` helpers from `src/lib/format.js`; depends on `Category`/`Store` lookups in static data.
- **`DealRow` props:** `deal`, `currency = "USD"` — compact horizontal link/row with icon tile, name, store + size, sale/original prices.
- **Used by:** `index.jsx`, `deals.index.jsx`, `deals.$dealId.jsx` (related), `seasonal.jsx`. `DealRow` is not imported by any active route in the recovered source.

### `FoodIcon.jsx` — category icon mapping

- **Exports:** default `FoodIcon({ name, className, strokeWidth })`, `IconTile({ name, tint, size, className })`, `TINTS`, `tintClass(tint)`.
- Maps 18 Lucide icons (`Apple`, `Beef`, `CookingPot`, `Cookie`, `Croissant`, `CupSoda`, `Fish`, `Flower2`, `Milk`, `PartyPopper`, `Salad`, `Scale`, `ShoppingBasket`, `Snowflake`, `Tag`, `Wheat`, `Citrus`, `Carrot`) keyed by names stored in `grocery.js`.
- `TINTS`: `sage`, `butter`, `blush`, `lavender`, `carrot`, `strawberry`; unknown falls back to `sage`.
- `IconTile` sizes `sm`/`md`/`lg`.
- **Used by:** `DealCard`, all storefront routes, `Bits` indirectly.

### `NotFound.jsx`

- Renders a centered 404 block with "Go back" (history.back) and "Start over" (`Link to="/"`), using `ui/button`.
- Wired as the root route's `notFoundComponent` in `__root.jsx` and router defaults in `router.jsx`.

### `DefaultCatchBoundary.jsx`

- Renders TanStack `ErrorComponent`, "Try again" (`router.invalidate()`), and Home/Go back buttons using `ui/button`.
- Wired as root route `errorComponent` and router default error component.

### Unused app hooks

- `src/hooks/use-mobile.jsx` — `useIsMobile()` with a 768 px matchMedia listener; not imported anywhere.
- `src/hooks/use-size.jsx` — `useSize(ref)` with `useLayoutEffect` + `ResizeObserver`; imported only by `src/components/ui/use-responsive-image.jsx`.

## 3. shadcn/Base44 UI kit (`src/components/ui/`) — 53 files

Status key: **ACTIVE** = reachable from active routes; **AUTH_ONLY** = reachable only through unwired auth boilerplate; **UNUSED** = not reachable from active app or auth boilerplate.

| File | Status | Main dependency / notes |
| --- | --- | --- |
| `accordion.jsx` | UNUSED | `@radix-ui/react-accordion`, lucide |
| `alert-dialog.jsx` | ACTIVE | `@radix-ui/react-alert-dialog`, `button`; used for clear-list confirmation |
| `alert.jsx` | UNUSED | CVA |
| `aspect-ratio.jsx` | UNUSED | `@radix-ui/react-aspect-ratio` |
| `avatar.jsx` | UNUSED | `@radix-ui/react-avatar` |
| `badge.jsx` | UNUSED | CVA |
| `breadcrumb.jsx` | UNUSED | `@radix-ui/react-slot`, lucide |
| `button.jsx` | ACTIVE | CVA, `@radix-ui/react-slot`; used by NotFound/DefaultCatchBoundary and auth |
| `calendar.jsx` | UNUSED | `react-day-picker`, lucide |
| `card.jsx` | UNUSED | — |
| `carousel.jsx` | UNUSED | `embla-carousel-react`, lucide |
| `chart.jsx` | UNUSED | `recharts` |
| `checkbox.jsx` | UNUSED | `@radix-ui/react-checkbox`, lucide |
| `collapsible.jsx` | UNUSED | `@radix-ui/react-collapsible` |
| `command.jsx` | AUTH_ONLY | `cmdk`, `dialog`, lucide |
| `context-menu.jsx` | UNUSED | `@radix-ui/react-context-menu`, lucide |
| `dialog.jsx` | AUTH_ONLY | `@radix-ui/react-dialog`, lucide |
| `drawer.jsx` | UNUSED | `vaul` |
| `dropdown-menu.jsx` | UNUSED | `@radix-ui/react-dropdown-menu`, lucide |
| `form.jsx` | UNUSED | `react-hook-form`, `@radix-ui/react-label`, `@radix-ui/react-slot` |
| `hover-card.jsx` | UNUSED | `@radix-ui/react-hover-card` |
| `image.jsx` | ACTIVE | Base44/Wix-aware image wrapper; fallback to `static.wixstatic.com`; uses responsive-image + helpers |
| `image-helpers.js` | ACTIVE | URL parsing/transforms for `media.base44.com`, `static.wixstatic.com`, `VITE_BASE44_MEDIA_HOST` |
| `input-otp.jsx` | AUTH_ONLY | `input-otp`, lucide |
| `input.jsx` | AUTH_ONLY | — |
| `label.jsx` | AUTH_ONLY | `@radix-ui/react-label`, CVA |
| `menubar.jsx` | UNUSED | `@radix-ui/react-menubar`, lucide |
| `navigation-menu.jsx` | UNUSED | `@radix-ui/react-navigation-menu`, CVA, lucide |
| `pagination.jsx` | UNUSED | `button`, lucide |
| `popover.jsx` | AUTH_ONLY | `@radix-ui/react-popover` |
| `progress.jsx` | UNUSED | `@radix-ui/react-progress` |
| `radio-group.jsx` | UNUSED | `@radix-ui/react-radio-group`, lucide |
| `resizable.jsx` | UNUSED | `react-resizable-panels`, lucide |
| `responsive-image.jsx` | ACTIVE | Renders optimized `<img>`/srcSet/blurred preview; `data-base44-image` attributes |
| `scroll-area.jsx` | UNUSED | `@radix-ui/react-scroll-area` |
| `select.jsx` | UNUSED | `@radix-ui/react-select`, lucide |
| `separator.jsx` | UNUSED | `@radix-ui/react-separator` |
| `sheet.jsx` | UNUSED | `@radix-ui/react-dialog`, CVA, lucide |
| `sidebar.jsx` | UNUSED | `@radix-ui/react-slot`, `sheet`, `tooltip`, `separator`, `skeleton`, `input`, `button` |
| `skeleton.jsx` | UNUSED | — |
| `slider.jsx` | UNUSED | `@radix-ui/react-slider` |
| `sonner.jsx` | ACTIVE | `sonner` Toaster + `next-themes` `useTheme`; root Toaster |
| `switch.jsx` | ACTIVE | `@radix-ui/react-switch`; settings toggles |
| `table.jsx` | UNUSED | — |
| `tabs.jsx` | UNUSED | `@radix-ui/react-tabs` |
| `textarea.jsx` | UNUSED | — |
| `toast.jsx` | UNUSED | `@radix-ui/react-toast`, CVA, lucide |
| `toaster.jsx` | UNUSED | `toast`, `use-toast` |
| `toggle-group.jsx` | UNUSED | `@radix-ui/react-toggle-group`, `toggle` |
| `toggle.jsx` | UNUSED | `@radix-ui/react-toggle`, CVA |
| `tooltip.jsx` | ACTIVE | `@radix-ui/react-tooltip`; store info tooltip |
| `use-responsive-image.jsx` | ACTIVE | ResizeObserver + Base44 `base44:image-replace` visual-edit event |
| `use-toast.jsx` | UNUSED | Toast reducer/state helper |

### Active UI-kit notes

- The only UI-kit surfaces rendered by the current app are `alert-dialog`, `button`, `image` (+ `image-helpers`, `responsive-image`, `use-responsive-image`), `sonner`, `switch`, and `tooltip`.
- `sonner.jsx` calls `useTheme` from `next-themes`, but no `ThemeProvider` is mounted; it falls back to the default/system theme.
- `image.jsx`/`responsive-image.jsx` are not generic shadcn code: they carry Base44 visual-editor hooks (`data-base44-image`, `base44:image-replace`, `data-source-location`) and Wix/Base44 media transform URLs (`/v1/fill|fit/...`). Replace them if leaving Base44.
- The rest of the shadcn kit is conventional template inventory and can be pruned wholesale unless the rebuild reuses specific primitives.

## 4. Auth boilerplate (`src/components/auth/`) — 16 files, all unwired

No route imports any of these; `src/routes/` contains no auth routes and `src/components/auth/AuthGate.jsx` is never mounted.

| File | Lines | Role |
| --- | ---: | --- |
| `AuthGate.jsx` | 35 | TanStack `beforeLoad` gate (`requireSignedIn`) + `AuthGateError`; reads cached `authQuery` from router QueryClient, redirects signed-out to `/login?returnTo=...`. |
| `AuthLayout.jsx` | 18 | Full-screen auth card layout. |
| `ConsentPage.jsx` | 255 | MCP OAuth consent page; calls `base44.mcp.getConsentInfo(ctx)` / `respondToConsent(ctx, action)`; intended for `/oauth/consent` (`ssr:false`). |
| `ForgotPasswordPage.jsx` | 57 | Password reset request via `base44.auth.resetPasswordRequest(email)`. |
| `GoogleIcon.jsx` | 10 | Inline Google SVG. |
| `LoginPage.jsx` | 299 | Email/password + social/SSO login; uses `loginWithMfa`, `signInWithProvider`, MFA flow; direct `/api/apps/<appId>/...` fetches; `returnTo`. |
| `MfaFlow.jsx` | 120 | MFA sign-in challenge/verify/setup flow UI. |
| `MfaManage.jsx` | 139 | MFA factor management (TOTP/SMS/trusted devices). |
| `MfaMethodSetup.jsx` | 187 | Shared authenticator/phone enrollment UI. |
| `MfaPage.jsx` | 183 | `/mfa` page: finishes sign-in/resume flow or manages factors; direct `/api/apps/<appId>/...` fetches. |
| `MfaParts.jsx` | 263 | Shared MFA primitives (card, code input using `input-otp`/`command`/`popover`, session-record wrapper). |
| `PasswordPolicy.jsx` | 36 | Renders password policy checklist. |
| `RegisterPage.jsx` | 241 | Registration → email OTP verification → `setToken`; access-request path via direct `/api/apps/<appId>/access-requests`; MFA-aware. |
| `ResetPasswordPage.jsx` | 102 | Reads `?token=` and calls `base44.auth.resetPassword`. |
| `UserNotRegistered.jsx` | 17 | Invite-only app "not registered" screen using `useAuth().logout`. |
| `parts.jsx` | 68 | Shared auth form fields/buttons/social providers and footer links. |

Supporting auth modules (not components): `src/lib/AuthContext.jsx` (client session query/context), `src/lib/authMfa.js`, `src/lib/authMfaFlow.js`, `src/lib/authReturnTo.js` (safe same-origin redirect sanitizer), `src/lib/passwordPolicy.js`.

## 5. Design system inventory

- **Framework:** Tailwind CSS v3.4 (`tailwind.config.js`), PostCSS/Autoprefixer, `tailwindcss-animate`, shadcn "new-york" config in `components.json`.
- **Colour tokens (HSL):** `--background`, `--foreground`, `--card`, `--popover`, `--primary`, `--secondary`, `--muted`, `--accent`, `--destructive`, `--border`, `--input`, `--ring`; custom `--forest`, `--moss`, `--sage`, `--cream`, `--ink`, `--strawberry`, `--carrot`, `--butter`, `--lavender`, `--blush`; sidebar and chart tokens are declared too.
- **Themes:** `garden` (default; no data-theme attribute), `butter` and `blush` via `[data-theme]` overrides; selected in settings, applied by `useSettings`.
- **Typography:** `font-heading`/`font-display` = Fraunces; `font-body` = DM Sans; `font-accent` = Caveat; `font-mono` = system mono stack. Loaded remotely in `__root.jsx`.
- **Radius/shape:** `--radius: 1.15rem` with `rounded-lg/md/sm` aliases; pages heavily use large `rounded-[2rem]`/`rounded-3xl` cards, pill buttons (`rounded-full`), and soft botanical blobs.
- **Components/style conventions:** custom components use Tailwind utility classes directly; no CSS modules; `cn()` = `clsx` + `tailwind-merge`; icon set is Lucide; icon tiles and category foods use `FoodIcon`; badges/pills for status and discounts; dashed-border empty states; inline SVG botanical dividers and bunny mark.
- **Motion:** `hover:-translate-y-0.5`, shadow transitions, animate-pulse loading, Tailwind animate utilities; no Framer Motion usage by active code.
- **Accessibility:** semantic links/buttons, aria-labels on icon buttons, `aria-hidden` decorative SVG; no automated a11y tests.
