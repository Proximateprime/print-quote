# QuoteDrop

Instant, link-in-bio style 3D-print quoting for small/hobby print shops. A seller sets up a quote
page once (`/s/their-shop`), shares that one link in their Instagram/TikTok/Etsy bio, and customers
upload an STL or 3MF, preview it in 3D, get an instant estimated price range, and send a quote
request — which lands in the seller's dashboard inbox for them to confirm.

Free while in early access.

**All prices shown to customers are automated estimates.** The seller always confirms the final
price before printing — this is stated on the quote page, next to the submit button, and again on
the confirmation screen.

## Features

- **Public quote page** (`/s/:slug`) — drag-and-drop or tap-to-upload STL/3MF, parsed off the main
  thread in a Web Worker; a three.js viewer with a build-plate grid sized to the seller's printer,
  orbit controls, wireframe toggle and reset view; live volume/bounding-box/weight/print-time
  stats; mm/inch unit toggle; bed-fit and non-manifold/open-mesh warnings; a gallery of finished
  pieces; material/color/infill/layer-height/quantity/turnaround/shipping/needed-by options (each
  individually toggleable per shop) with an instantly-updating price range (or a single price, or
  "request a quote" with no price shown — seller's choice); a contact form with a spam honeypot;
  upload progress; and a confirmation screen. The page is styled in the seller's own brand color,
  logo and tagline.
- **Example shop** (`/s/example`) — a client-side-only demo shop (no database row) so anyone can
  try the customer side without a seller signing up. Clearly labeled; submitting is disabled.
- **Seller dashboard** (`/dashboard`, magic-link or email/password auth) — a 5-step onboarding
  wizard for first-time sellers, then three tabs:
  - **Inbox** — filterable order list (All/New/Quoted/Accepted/Done) with counts, and a detail
    panel with the full order (including the customer's material/color/infill/layer-height/
    turnaround/needed-by choices), mesh stats, a 3D preview of the uploaded file, a signed-URL
    download link, a quoted-price + seller-notes form, status controls, a prefilled "email
    customer" mailto link, and delete (with file cleanup).
  - **Shop settings** — name/slug/tagline/logo/brand color, a gallery uploader (up to 8 photos),
    currency, a fully-custom materials editor (price, density, print-speed multiplier, named
    colors with optional hex swatches, enabled/reorder), the pricing formula inputs (with plain
    labels and help text, advanced settings collapsed, and a live price preview), customer
    options (infill choices, layer-height choices with a time multiplier, turnaround options with
    a percent or flat surcharge, max quantity), shipping options, a "what customers see" section
    of field-visibility toggles (including price-display mode), bed size, max upload size, contact
    note, and a published toggle.
  - **Share** — the public URL with a copy button, a client-generated QR code (SVG), an "open my
    page" link, and tips for where to put the link.
- **Landing page** (`/`) for sellers, a **privacy page** (`/privacy`) in plain words, and a
  friendly 404 for unknown/unpublished shop links (generic copy for other unknown routes).
- **Feedback** — a "What else do you need?" link in the footer of every page opens a short form
  (message required, optional name/email, hidden honeypot) that posts straight to the database.
  It never sends an email to anyone.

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
   fixed 0.1 h warmup, **then multiplied by the chosen layer-height's time multiplier** (finer
   layers print slower) — computed per unit (quantity multiplies afterwards, no batching discount).
6. **Cost per unit** — `material_cost (weight_kg * $/kg) + print_time_h * machine_$/hour`.
7. **Turnaround surcharge** — `(marked-up cost + setup fee + handling) * surcharge_pct/100 +
   surcharge_flat`, added to the subtotal for whichever turnaround option the customer picked
   (e.g. a rush option).
8. **Order total** — `per_unit_cost * quantity * (1 + markup_pct/100) + setup_fee + handling +
   turnaround_surcharge`, floored at the shop's minimum order (the customer sees a "Minimum order
   $X applies" note when this floor kicks in), then the chosen shipping price is added.
9. **Price shown to the customer** — a range (`total * (1 ± range_spread_pct/100)`, low end never
   below the minimum order), a single number, or hidden entirely ("Request a quote" mode) —
   whichever the seller picked in "What customers see."

Default material presets for new shops: PLA ($20/kg, 1.24 g/cm³), PETG ($22/kg, 1.27 g/cm³, 0.8×
speed), TPU 95A ($30/kg, 1.21 g/cm³, 0.35× speed) enabled; ABS and ASA included disabled — these
are only a starting point, sellers can edit, reorder, delete or add any material. Default shop
settings: $1.50/h machine rate, 8 mm³/s flow, 15% infill, 0.25 wall factor, $3 setup fee, 30%
markup, $10 minimum order, 15% range spread, a 256×256×256 mm bed (Bambu Lab P1S), a Standard/Rush
turnaround pair, three layer-height choices (0.12/0.2/0.28 mm), and two shipping options ("Local
pickup" $0, "Standard shipping" $8).

## Tech stack

Vite + TypeScript + [Preact](https://preactjs.com/) (`preact-router` for routing),
[three.js](https://threejs.org/) (lazy-loaded only on pages that need it — the viewer and its
dependents are in their own chunk), [`@supabase/supabase-js`](https://supabase.com/docs/reference/javascript)
v2, [`qrcode`](https://www.npmjs.com/package/qrcode) for the Share tab, [`fflate`](https://www.npmjs.com/package/fflate)
for unzipping 3MF packages, and self-hosted [`@fontsource`](https://fontsource.org/) builds of
Space Grotesk (headings/wordmark) and Inter (body) — no Google Fonts CDN, so the CSP stays
`script-src 'self'`/`font-src 'self'`. Tests: Vitest (+ jsdom) for unit tests, Playwright
(Chromium) for end-to-end tests at two viewport projects (`desktop` 1280×800, `mobile` 390×844).

## Brand

- **Name**: QuoteDrop. **Wordmark**: "Quote" in ink, "Drop" in brand orange, Space Grotesk,
  tight letter-spacing (`src/components/Brand.tsx`).
- **Mark**: an original droplet built from five stacked horizontal bars (narrow at the top,
  widest at the bottom) — like the layer lines of a 3D print forming a drop.
- **Palette** (CSS variables in `src/index.css`): ink `#14213D` (headings), body `#3D4556`, muted
  `#6B7280`, warm background `#FAF7F2`, surface `#FFFFFF`, border `#E7E1D8`. Brand orange
  `#E8590C` is reserved for decorative use (logo, wordmark, non-text accents, focus ring) because
  white text on it is only ~3.6:1 contrast; interactive elements that carry text (buttons,
  selected chips/tabs) use a darker shade, `#C2410C` (~5.2:1 with white), assigned to the
  `--accent` variable. A seller's own brand color overrides `--accent` (and a computed
  black-or-white `--accent-contrast`, via `src/lib/color.ts`) only within their `/s/:slug` page.
- **Type**: Space Grotesk 600/700 for headings, Inter 400/500/600 for body, tabular numerals for
  prices.
- **Voice**: plain, first-person-singular (Mark is a solo builder), short sentences, no hype words,
  no exclamation marks, US English.

## Project layout

```
src/lib/            pure logic: mesh parsing (stl.ts, threemf.ts, analyze.ts), pricing.ts,
                     presets.ts, validate.ts, slug.ts, money.ts, time.ts, color.ts, meta.ts,
                     feedback.ts, authError.ts, withTimeout.ts, supabase.ts, api.ts, auth.ts
src/workers/         parse.worker.ts — STL/3MF parsing + analysis off the main thread
src/viewer/           Viewer.ts — the three.js build-plate viewer
src/components/       shared UI (Brand, Footer, FeedbackForm, ConfigError) and
                     src/components/dashboard/* (dashboard-only)
src/pages/             Landing, Login, Dashboard, ShopPage, Privacy, NotFound
tests/unit/            Vitest unit tests
tests/fixtures/         generated STL/3MF test fixtures (see scripts/gen-fixtures.mjs)
tests/e2e/              Playwright end-to-end tests (mocks.ts has shared fixtures/mocks)
supabase/migrations/    the database schema — see below for which are applied vs. pending
```

## Backend: Supabase schema & RLS

The Postgres schema, column-level grants and row-level security policies are fully defined in
`supabase/migrations/`:

- **`0001_print_quote.sql`**, **`0002_fix_storage_policies.sql`**, **`0003_bed_and_delete.sql`** —
  **already applied**. `public.pq_shops` (one shop per `auth.users` row), `public.pq_orders`
  (customer-insert-only, rate-limited, owner-read/update/delete), `public.pq_rate` (private
  rate-limit ledger), storage buckets `pq-models` (private) and `pq-logos` (public).
- **`0004_customization.sql`** — **written, NOT yet applied.** Additive/idempotent: adds
  `brand_color`, `gallery`, `infill_choices`, `layer_height_choices`, `default_layer_height_mm`,
  `max_quantity`, `turnaround_options`, `field_visibility` to `pq_shops`; adds `layer_height_mm`,
  `turnaround_option`, `turnaround_surcharge`, `needed_by` to `pq_orders`; creates the public-read,
  owner-write `pq-gallery` storage bucket; and tightens `pq-logos` to the app's own stricter check
  (≤1 MB, no SVG). The app's TypeScript already targets this schema — **someone with the Supabase
  dashboard needs to run this migration before deploying the current `main`.**
- **`0005_app_feedback.sql`** — **written, NOT yet applied.** Additive/idempotent, and written to
  be identical across QuoteDrop/PlanMeter/AgentConfig (same shared Supabase project, one
  `app_feedback` table keyed by an `app` column). Insert-only for `anon`/`authenticated` (no
  select/update/delete), rate-limited to 5/minute/app via a private-schema ledger table, same
  pattern as `pq_rate`.

The app mirrors every constraint client-side in [`src/lib/validate.ts`](src/lib/validate.ts) so
users get instant feedback instead of a failed request, but the database is the source of truth.

## Environment variables

| Variable | Description |
| --- | --- |
| `VITE_SUPABASE_URL` | Your Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Your Supabase anon/publishable key (never the service-role key) |

If these are missing at build/runtime, the app shows a clear "Configuration needed" screen in dev
builds, or a plain "This page is having trouble loading" message in production (see
[`src/components/ConfigError.tsx`](src/components/ConfigError.tsx)).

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

## Auth

Sellers can sign in with a Supabase **magic link** (`signInWithOtp`) or with **email + password**
(`signUp`/`signInWithPassword`) — both tabs are on `/login`. A bad or expired magic link redirects
back with a `#error=...&error_description=...` hash (or forwards that as `?authError=` from
`/dashboard`); the app parses it and shows "That sign-in link expired or was already used. Send a
new one." instead of failing silently. Every Supabase Auth error is mapped to a plain sentence (see
[`src/lib/authError.ts`](src/lib/authError.ts)) — raw API text is never shown to the user.

### Mark-only setup (whoever administers the Supabase/Netlify projects)

- Supabase Auth **Site URL** must be `https://print-quote.netlify.app` and **Redirect URLs** must
  include `https://print-quote.netlify.app/**` (and `http://localhost:5173/**` for dev), or both
  magic-link and password-signup confirmation redirects will be rejected.
- Supabase's built-in email sender **only delivers to project team members** by default — real
  (public) signups won't receive their magic link or confirmation email until a custom SMTP
  provider is configured in Supabase Auth settings.
- Apply `supabase/migrations/0004_customization.sql` and `0005_app_feedback.sql` before deploying
  this `main` (see "Backend" above) — the app's TypeScript already assumes both.

## Testing

```bash
npm run test          # Vitest unit tests (pure logic: mesh parsing, pricing, validation, etc.)
npm run test:e2e       # Playwright, both viewport projects, fully mocked Supabase — deterministic
npm run test:all        # both of the above
```

`test:e2e` runs two projects: `desktop` (1280×800) and `mobile` (390×844, touch-enabled). Specs
cover the full customer and seller flows, brand customization, field-visibility toggles, loading/
empty/error states for every data fetch (with a Retry button), the feedback form, dead-link
checking across every route, console/CSP-violation-free pages, Open Graph tags, and a text check
that the app contains no "we/our" language.

### Screenshots

```bash
SHOTS=1 npx playwright test tests/e2e/screenshots.spec.ts --project=desktop   # writes ./screenshots/after/*.png
```

### Live end-to-end test

[`tests/e2e/live.spec.ts`](tests/e2e/live.spec.ts) runs against the **real** Supabase backend using
a confirmed test-seller account (credentials in `../.secrets/pqtest.env`, read directly by the
test — never logged or printed). It signs in via a direct REST call (not `supabase-js`, which
needs a native `WebSocket` global unavailable in Node < 22) and injects the resulting session into
`localStorage`.

It drives the real dashboard UI to create-or-update a shop at slug `jarvis-smoke-test`, sets a
brand color and a custom material, opens the public page in a **separate, unauthenticated browser
context**, picks the custom material, a rush turnaround and a finer layer height, and submits a
real quote request — then, back in the seller's context, finds that order in the inbox (confirming
the chosen material/turnaround/layer-height show up), marks it quoted with a price, verifies the
signed download URL actually returns the file, deletes the order, and sets the shop back to
**unpublished**. It's idempotent and always cleans up after itself (an `afterAll` safety net runs
even if the UI flow fails midway). It only runs when both `LIVE=1` and `BASE_URL` are set, so it's
never picked up by a normal `npm run test:e2e`.

```bash
npm run build:local
npm run preview:local &     # vite preview on :4173, built with real Supabase credentials
npm run test:live            # sources ../.secrets/supabase.env, sets LIVE=1 + BASE_URL for you
```

A second, read-only live test checks that `/`, `/login`, `/privacy`, `/s/example`, an unknown slug
and the (unpublished) smoke-test shop render correctly on the real backend with no console/CSP
errors — using both a text-based console filter and a `securitypolicyviolation` event listener, so
nothing slips past silently.

```bash
npm run test:deployed   # LIVE=1, BASE_URL=https://print-quote.netlify.app: all mocked specs + live specs
```

## Deploying (Netlify)

Live at **https://print-quote.netlify.app** (private repo `Proximateprime/print-quote`), deployed
with the Netlify CLI (`netlify deploy --build --prod`) with the two `VITE_SUPABASE_*` env vars set
on the site.

1. Apply `supabase/migrations/0004_customization.sql` and `0005_app_feedback.sql` (see "Backend").
2. Push this repo to GitHub, link a Netlify site to it (build command `npm run build`, publish
   directory `dist` — already configured in [`netlify.toml`](netlify.toml), which also sets the
   SPA catch-all redirect and security headers/CSP).
3. Set `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` in Netlify's site settings.
4. Set the Supabase Auth Site URL / Redirect URLs and (if real sellers need email) custom SMTP —
   see "Mark-only setup" above.

### A note on the CSP console warning

Netlify's free tier injects `<script async src="/.netlify/scripts/hud?variant=public" ...>` into
every deployed page — an owner/visitor badge, unrelated to this app, with no way to turn it off on
the free plan. That script builds its UI inside a `srcdoc` iframe using an inline `<script>`, which
inherits this app's strict `script-src 'self'` CSP and would otherwise log a violation. Since the
inline script's hash is fixed (`sha256-BkKP2XO6WOEc3kXOiLr2ZoY83hamalKjPY9xBcbXVuw=` — confirmed
identical across deploys), it's explicitly allow-listed in `netlify.toml`'s `script-src` rather
than loosening the policy with `'unsafe-inline'`. No other inline script exists anywhere in this
app's own HTML or build output.

## Known limitations

- Bed-fit checking is axis-aligned only; it doesn't try rotating the model to see if it could fit.
- The non-manifold/open-mesh check is a heuristic, not a full topological validation.
- No batching/multi-part discount for quantity.
- Realtime inbox updates are not implemented — the Inbox has a manual refresh button and refetches
  on window focus instead; every fetch times out to a human error (with a Retry button) after 10s.
- This is a client-only SPA with no server-side rendering, so a social-media crawler that doesn't
  execute JavaScript only ever sees the static homepage's Open Graph tags — a shared link to a
  specific `/s/:slug` page won't get a shop-specific preview card. In-browser tab titles/meta
  update correctly per route via JavaScript regardless.
- The main JS bundle for the viewer (three.js + OrbitControls + pricing logic) is a single lazy
  chunk (~140 KB gzip), loaded only on `/s/:slug` and `/dashboard`. The initial load for `/` and
  `/login` is ~73 KB gzip of JS plus ~4 KB gzip of CSS (fonts load their matching subset lazily via
  `unicode-range`).

## License

Copyright (c) 2026 Proximateprime. All rights reserved. This is proprietary software: you may
not use, copy, modify or distribute it without written permission. See [LICENSE](LICENSE).
