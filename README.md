# QuoteDrop

Instant, link-in-bio style 3D-print quoting for small/hobby print shops. A seller sets up a
quote page once (`/s/their-shop`), shares that one link in their Instagram/TikTok/Etsy bio, and
customers upload an STL or 3MF, preview it in 3D, get an instant estimated price range, and send
a quote request — which lands in the seller's dashboard inbox for them to confirm.

**All prices shown to customers are automated estimates.** The seller always confirms the final
price before printing — this is stated on the quote page, next to the submit button, and again on
the confirmation screen.

## Features

- **Public quote page** (`/s/:slug`) — drag-and-drop or tap-to-upload STL/3MF, parsed off the main
  thread in a Web Worker; a three.js viewer with a build-plate grid sized to the seller's printer,
  orbit controls, wireframe toggle and reset view; live volume/bounding-box/weight/print-time
  stats; mm/inch unit toggle (with an inches suggestion for suspiciously tiny models); bed-fit and
  non-manifold/open-mesh warnings; material/colour/infill/quantity/shipping options with an
  instantly-updating price range; a contact form with a spam honeypot; upload progress; and a
  confirmation screen.
- **Seller dashboard** (`/dashboard`, magic-link auth) — a 5-step onboarding wizard for first-time
  sellers (shop info → materials → pricing → shipping → publish), then three tabs:
  - **Inbox** — filterable order list (All/New/Quoted/Accepted/Done) with counts, and a detail
    panel with the full order, mesh stats, a 3D preview of the uploaded file, a signed-URL
    download link, a quoted-price + seller-notes form, status controls, a prefilled "email
    customer" mailto link, and delete (with file cleanup).
  - **Shop settings** — name/slug/tagline/logo, currency, a materials editor (price, density,
    print-speed multiplier, colours, enabled), the pricing formula inputs (with a live price
    preview for a 20 mm calibration cube and a 50 g part), bed size, max upload size, shipping
    options, contact note, and a published toggle.
  - **Share** — the public URL with a copy button, a client-generated QR code (SVG), an "open my
    page" link, and tips for where to put the link.
- **Landing page** (`/`) for sellers, and a friendly 404 for unknown/unpublished shop links.

## How is this estimated?

The formulas (implemented in [`src/lib/pricing.ts`](src/lib/pricing.ts) and
[`src/lib/mesh/analyze.ts`](src/lib/mesh/analyze.ts), unit-tested in
[`tests/unit/pricing.test.ts`](tests/unit/pricing.test.ts) and
[`tests/unit/analyze.test.ts`](tests/unit/analyze.test.ts)):

1. **Volume** — the STL/3MF triangle mesh is parsed into a flat triangle soup (3MF build-item and
   component transforms are applied to each vertex). Volume is the absolute value of the sum of
   signed tetrahedron volumes `dot(a, cross(b, c)) / 6` over every triangle `(a, b, c)` relative to
   the origin — this works for any closed mesh regardless of triangle winding direction. The
   bounding box comes from the min/max of all vertices.
2. **Manifold check** — a simple heuristic: every edge of a closed, consistently-wound mesh must
   be shared by exactly two triangles (checked directly for meshes up to 300k triangles), and the
   ratio of `|signed volume| / sum(|signed tetra volume per triangle|)` should be close to 1; a low
   ratio means triangles are cancelling each other out (open geometry or inconsistent normals).
3. **Effective (printed) volume** — `V * (wall_factor + (1 - wall_factor) * infill)`, where
   `wall_factor` is the shop's configured share of the part that always prints solid (walls,
   top/bottom layers) regardless of infill, clamped to `0..1`.
4. **Weight (g)** — `effective_volume_cm3 * material_density_g_cm3`.
5. **Print time (h)** — `effective_volume_mm3 / (volumetric_flow_mm3_s * material.speed_multiplier)
   / 3600 * 1.1 + 0.1`, i.e. the raw extrusion time plus a 10% travel/heating overhead, plus a
   fixed 0.1 h warmup, computed **per unit** (quantity multiplies afterwards, no batching discount
   in v1).
6. **Cost per unit** — `material_cost (weight_kg * $/kg) + print_time_h * machine_$/hour`.
7. **Order total** — `per_unit_cost * quantity * (1 + markup_pct/100) + setup_fee + labor_per_order`,
   floored at the shop's minimum order, then the chosen shipping price is added.
8. **Price range** — `total * (1 ± range_spread_pct/100)`, with the low end never going below the
   shop's minimum order.

Default material presets for new shops: PLA ($20/kg, 1.24 g/cm³), PETG ($22/kg, 1.27 g/cm³, 0.8×
speed), TPU 95A ($30/kg, 1.21 g/cm³, 0.35× speed) enabled; ABS and ASA included disabled. Default
shop settings: $1.50/h machine rate, 8 mm³/s flow, 15% infill, 0.25 wall factor, $3 setup fee, 30%
markup, $10 minimum order, 15% range spread, a 256×256×256 mm bed (Bambu Lab P1S), and two shipping
options ("Local pickup" $0, "Standard shipping" $8).

## Tech stack

Vite + TypeScript + [Preact](https://preactjs.com/) (`preact-router` for routing),
[three.js](https://threejs.org/) (lazy-loaded only on pages that need it — the viewer and its
dependents are in their own chunk), [`@supabase/supabase-js`](https://supabase.com/docs/reference/javascript)
v2, [`qrcode`](https://www.npmjs.com/package/qrcode) for the Share tab, and
[`fflate`](https://www.npmjs.com/package/fflate) for unzipping 3MF packages. Tests: Vitest (+
jsdom) for unit tests, Playwright (Chromium) for end-to-end tests.

## Project layout

```
src/lib/            pure logic: mesh parsing (stl.ts, threemf.ts, analyze.ts), pricing.ts,
                     presets.ts, validate.ts, slug.ts, money.ts, time.ts, supabase.ts, api.ts, auth.ts
src/workers/         parse.worker.ts — STL/3MF parsing + analysis off the main thread
src/viewer/           Viewer.ts — the three.js build-plate viewer
src/components/       shared UI (Brand, ConfigError) and src/components/dashboard/* (dashboard-only)
src/pages/             Landing, Login, Dashboard, ShopPage, NotFound
tests/unit/            Vitest unit tests
tests/fixtures/         generated STL/3MF test fixtures (see scripts/gen-fixtures.mjs)
tests/e2e/              Playwright end-to-end tests (mocks.ts has shared fixtures/mocks)
supabase/migrations/    the already-applied database schema (see below) — do not re-run these
```

## Backend: Supabase schema & RLS

The Postgres schema, column-level grants and row-level security policies are fully defined in
[`supabase/migrations/0001_print_quote.sql`](supabase/migrations/0001_print_quote.sql),
[`0002_fix_storage_policies.sql`](supabase/migrations/0002_fix_storage_policies.sql) and
[`0003_bed_and_delete.sql`](supabase/migrations/0003_bed_and_delete.sql) — read those for the exact
constraints. Summary:

- **`public.pq_shops`** — one shop per `auth.users` row (`owner_id` defaults to `auth.uid()`,
  never sent on insert). Anyone can read published shops; only the owner can read/write their own
  (including unpublished). Slugs are validated both client-side
  ([`src/lib/slug.ts`](src/lib/slug.ts)) and by a `CHECK` constraint + a reserved-word list.
- **`public.pq_orders`** — anonymous/authenticated users may only **insert** the customer-facing
  columns into a *published* shop; a trigger forces `status = 'new'`, rate-limits anonymous
  inserts to 10/hour/IP (raising `rate_limited: ...`, shown to the customer as a friendly banner),
  and requires `file_path` to start with `<shop_id>/`. Only the shop owner can read, update
  (`status`, `quoted_price`, `seller_notes` only) or delete orders.
- **`public.pq_rate`** — a private IP-hash ledger used only by the rate-limit trigger.
- **Storage `pq-models`** (private, 50 MB limit) — anyone can upload to
  `<shop_id>/<order_id>/<safe-file-name>.stl|.3mf` for a published shop (insert-only, no upsert);
  only the shop owner can read (via `createSignedUrl`) or delete.
- **Storage `pq-logos`** (public, 2 MB, png/jpeg/webp/svg) — the owner uploads to
  `<auth.uid()>/logo-<timestamp>.<ext>`; the public URL is stored on `pq_shops.logo_url`.

The app mirrors every one of these constraints client-side in
[`src/lib/validate.ts`](src/lib/validate.ts) so users get instant feedback instead of a failed
request, but the database is the source of truth and will reject anything out of range regardless.

**This schema and its storage buckets/policies are already provisioned** — the app only needs the
two env vars below; it has no DB-admin access and the migrations are not meant to be re-run by the
app itself (they're included here purely for reference/documentation).

## Environment variables

| Variable | Description |
| --- | --- |
| `VITE_SUPABASE_URL` | Your Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Your Supabase anon/publishable key (never the service-role key) |

If these are missing at build/runtime, the app shows a clear "Configuration needed" screen instead
of crashing (see [`src/components/ConfigError.tsx`](src/components/ConfigError.tsx)).

For local development, real credentials live outside this folder at `../.secrets/supabase.env`
(two lines, `VITE_SUPABASE_URL=...` / `VITE_SUPABASE_ANON_KEY=...`) and are **not** committed. The
`*:local` npm scripts source that file automatically.

## Running locally

```bash
npm install
npm run dev              # http://localhost:5173, requires VITE_SUPABASE_* in your shell env
# — or, using the real local secrets file —
npm run build:local && npm run preview:local   # production build + preview on :4173
```

## Auth setup notes (for whoever administers the Supabase project)

- Sellers sign in with a Supabase **magic link** (`signInWithOtp`), redirecting to `/dashboard`.
  The Supabase Auth **Site URL** and **Redirect URLs** allow-list must include both
  `http://localhost:5173` (dev) and the deployed Netlify URL (e.g.
  `https://your-site.netlify.app/dashboard` and the bare origin), or the magic-link redirect will
  be rejected.
- By default, Supabase's built-in email sender **only delivers to project team members** — real
  (public) signups will not receive their magic link until a custom SMTP provider is configured in
  Supabase Auth settings.
- There is **no password login** in the production UI, by design — magic link only.

## Testing

```bash
npm run test          # Vitest unit tests (pure logic: mesh parsing, pricing, validation, etc.)
npm run test:e2e       # Playwright, Chromium, fully mocked Supabase (page.route) — deterministic
npm run test:all        # both of the above
```

### Live end-to-end test

[`tests/e2e/live.spec.ts`](tests/e2e/live.spec.ts) runs against the **real** Supabase backend using
a confirmed test-seller account (credentials in `../.secrets/pqtest.env`, read directly by the
test — never logged or printed). It signs in via a direct REST call to
`/auth/v1/token?grant_type=password` (not `supabase-js`, which requires a native `WebSocket`
global unavailable in Node < 22) and injects the resulting session into `localStorage` under
Supabase's `sb-<project-ref>-auth-token` key before navigating.

It drives the real dashboard UI to create-or-update a shop at slug `jarvis-smoke-test`, opens the
public page in a **separate, unauthenticated browser context** and submits a real quote request,
then — back in the seller's context — finds that order in the inbox, marks it quoted with a price,
verifies the signed download URL actually returns the file, deletes the order (and its storage
file), and finally sets the shop back to **unpublished**. It's idempotent: running it again detects
the existing shop and updates it via the Settings tab instead of the onboarding wizard, and always
cleans up after itself — safe to run repeatedly. It only runs when both `LIVE=1` and `BASE_URL` are
set, so it's never picked up by a normal `npm run test:e2e`.

It only needs `VITE_SUPABASE_*` for its own Node process (not baked into a build), so it can run
against any already-running server — most commonly a local preview of the real `build:local`
output:

```bash
npm run build:local
npm run preview:local &     # vite preview on :4173, built with real Supabase credentials
npm run test:live            # sources ../.secrets/supabase.env, sets LIVE=1 + BASE_URL for you
```

It can equally be pointed at a deployed site: `LIVE=1 BASE_URL=https://your-site.netlify.app npx
playwright test tests/e2e/live.spec.ts` (still sourcing `VITE_SUPABASE_*` into the shell first).

Because the public quote page's insert is rate-limited to 10/hour/IP, avoid running the live test
many times in quick succession.

A second, read-only live test checks that `/`, `/login`, an unknown slug and the (unpublished)
smoke-test shop render correctly on the real backend with no console/CSP errors. Both live tests
run serially, and an `afterAll` safety net deletes any leftover `smoke-test@example.com` orders and
their files and unpublishes the smoke-test shop even if the UI flow fails midway.

### Against the deployed site

```bash
npm run test:deployed   # LIVE=1, BASE_URL=https://print-quote.netlify.app: all mocked specs + live specs
```

The mocked specs work against a deployed build too: `tests/e2e/mocks.ts` derives the supabase-js
storage key from `VITE_SUPABASE_URL` when `BASE_URL` is set, and every Supabase request is still
intercepted by `page.route`. (Netlify's own injected HUD iframe triggers an inline-script CSP
message from `about:srcdoc`; the live tests ignore that one source since it isn't part of the app.)

## Deploying (Netlify)

Live at **https://print-quote.netlify.app** (private repo `Proximateprime/print-quote`), deployed
with the Netlify CLI (`netlify deploy --build --prod`) with the two `VITE_SUPABASE_*` env vars set
on the site. Netlify's team-login visitor protection was turned off so the page is public.

1. Push this repo to GitHub.
2. Create a Netlify site from the repo (or link it with the CLI). Build command `npm run build`, publish directory `dist`
   (already configured in [`netlify.toml`](netlify.toml), which also sets the SPA catch-all
   redirect and security headers/CSP).
3. Set the `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` environment variables in Netlify's site
   settings.
4. Add the deployed URL to Supabase Auth's Site URL / Redirect URLs allow-list (see "Auth setup
   notes" above), and configure custom SMTP if real sellers need to receive magic-link emails.

## Known limitations

- Bed-fit checking is axis-aligned only; it doesn't try rotating the model to see if it could fit.
- The non-manifold/open-mesh check is a heuristic (edge-sharing count + volume-consistency ratio),
  not a full topological validation — good enough to warn, not a replacement for slicer repair.
- No batching/multi-part discount for quantity, and print time estimates assume one plate at a
  time (no multi-part packing simulation).
- Realtime inbox updates are not implemented (by design, per the brief) — the Inbox has a manual
  refresh button and refetches on window focus instead.
- Upload progress is real (byte-level, via a raw `XMLHttpRequest` to the Storage REST endpoint,
  since `supabase-js`'s fetch-based client doesn't expose progress events); parse progress is
  partially synthetic (file-read progress is real; the worker-side parse/analyze step reports a
  single jump rather than granular progress, since STL/3MF parsing doesn't have natural
  checkpoints to report against).
- The main JS bundle for the viewer (three.js + OrbitControls) is a single ~570 KB (143 KB gzip)
  chunk; it's already lazy-loaded only on the pages that need it (`/s/:slug` and `/dashboard`), but
  hasn't been split further.

## Screenshots

Captured with mocked Supabase data (deterministic) by `tests/e2e/screenshots.spec.ts`:

```bash
SHOTS=1 npx playwright test tests/e2e/screenshots.spec.ts   # writes ./screenshots/*.png
```

| Customer quote page (desktop) | Customer quote page (mobile) | Seller inbox |
| --- | --- | --- |
| ![](screenshots/desktop-quote-page.png) | ![](screenshots/mobile-quote-page.png) | ![](screenshots/desktop-dashboard-inbox.png) |
