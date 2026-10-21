/**
 * Live smoke test against the REAL Supabase backend, using the confirmed test seller account.
 * Only runs when LIVE=1 and BASE_URL are set (see package.json's `test:live` script), e.g.:
 *
 *   npm run build:local
 *   npm run preview:local &        # vite preview on :4173, built with real env vars
 *   npm run test:live              # LIVE=1 BASE_URL=http://localhost:4173
 *
 * It drives the real dashboard UI to create-or-update a shop at slug `jarvis-smoke-test`,
 * submits a real quote request as an anonymous customer, manages it as the seller, verifies
 * the signed download URL works, deletes the order, and leaves the shop unpublished again so
 * repeated runs (and leaving the environment afterwards) are safe. It does not print secrets.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'

const SLUG = 'jarvis-smoke-test'
const SHOP_NAME = 'Smoke Test Prints'
const CUSTOMER_NAME = 'Jarvis Smoke Test'
const CUSTOMER_EMAIL = 'smoke-test@example.com'
const FIXTURE_PATH = 'tests/fixtures/cube20mm-binary.stl'
const BRAND_COLOR = '#0F766E'
const CUSTOM_MATERIAL_NAME = 'Silk PLA Gold'

/** Registers console + CSP-violation listeners on a page; call assertNoCspViolations() after navigation/actions. */
function watchForCsp(page: import('@playwright/test').Page) {
  const consoleErrors: string[] = []
  page.on('console', (msg) => {
    // Netlify's own injected free-tier HUD badge (about:srcdoc iframe) is not part of this app;
    // its inline script hash is explicitly allow-listed in netlify.toml, so it should not violate.
    if (msg.type() === 'error' && msg.location().url !== 'about:srcdoc') consoleErrors.push(msg.text())
  })
  page.on('pageerror', (err) => consoleErrors.push(err.message))
  return {
    consoleErrors,
    async installCspListener() {
      await page.addInitScript(() => {
        ;(window as unknown as { __csp: string[] }).__csp = []
        window.addEventListener('securitypolicyviolation', (e) => {
          ;(window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective}: ${e.blockedURI}`)
        })
      })
    },
    async assertNoCspViolations() {
      const violations = await page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? [])
      expect(violations, 'no CSP violations').toEqual([])
      expect(consoleErrors.filter((e) => /content security policy|refused to/i.test(e)), 'no CSP-related console errors').toEqual([])
    },
  }
}

test.describe('Live smoke test (real Supabase backend)', () => {
  test.describe.configure({ mode: 'serial' })
  test.skip(!process.env.LIVE || !process.env.BASE_URL, 'Set LIVE=1 and BASE_URL to run the live smoke test.')

  const supabaseUrl = process.env.VITE_SUPABASE_URL ?? ''
  const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY ?? ''
  const storageKey = supabaseUrl ? `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token` : ''

  function readTestCredentials(): { email: string; password: string } {
    const envPath = path.resolve(process.cwd(), '..', '.secrets', 'pqtest.env')
    const text = readFileSync(envPath, 'utf8')
    const vars: Record<string, string> = {}
    for (const line of text.split('\n')) {
      const m = line.match(/^([A-Z_]+)=(.*)$/)
      if (m) vars[m[1]] = m[2].trim()
    }
    if (!vars.PQ_TEST_EMAIL || !vars.PQ_TEST_PASSWORD) {
      throw new Error('PQ_TEST_EMAIL / PQ_TEST_PASSWORD not found in ../.secrets/pqtest.env')
    }
    return { email: vars.PQ_TEST_EMAIL, password: vars.PQ_TEST_PASSWORD }
  }

  // Uses a raw REST call instead of supabase-js here: supabase-js's realtime client requires a
  // WebSocket global that isn't available in Node 20 (only Node 22+), and we don't need realtime
  // for this test — just a session to inject into the browser's localStorage.
  async function signInTestSeller(email: string, password: string) {
    const res = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: supabaseAnonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    if (!res.ok) {
      const text = await res.text()
      throw new Error(`Could not sign in the test seller (status ${res.status}): ${text.slice(0, 300)}`)
    }
    const data = (await res.json()) as {
      access_token: string
      refresh_token: string
      expires_in: number
      expires_at?: number
      token_type: string
      user: { id: string; email?: string }
    }
    return {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: data.expires_at ?? Math.floor(Date.now() / 1000) + data.expires_in,
      expires_in: data.expires_in,
      token_type: data.token_type,
      user: data.user,
    }
  }

  // Safety net: even if the UI flow fails midway, remove any smoke-test orders + files and
  // unpublish the smoke-test shop, using the test seller's own (RLS-scoped) session.
  test.afterAll(async () => {
    if (!process.env.LIVE || !process.env.BASE_URL || !supabaseUrl || !supabaseAnonKey) return
    const { email, password } = readTestCredentials()
    const { access_token } = await signInTestSeller(email, password)
    const headers = { apikey: supabaseAnonKey, Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json' }
    const shops = (await (await fetch(`${supabaseUrl}/rest/v1/pq_shops?slug=eq.${SLUG}&select=id`, { headers })).json()) as Array<{ id: string }>
    for (const shop of shops) {
      const orders = (await (
        await fetch(`${supabaseUrl}/rest/v1/pq_orders?shop_id=eq.${shop.id}&customer_email=eq.${encodeURIComponent(CUSTOMER_EMAIL)}&select=id,file_path`, { headers })
      ).json()) as Array<{ id: string; file_path: string }>
      if (orders.length > 0) {
        await fetch(`${supabaseUrl}/storage/v1/object/pq-models`, {
          method: 'DELETE',
          headers,
          body: JSON.stringify({ prefixes: orders.map((o) => o.file_path) }),
        })
        await fetch(`${supabaseUrl}/rest/v1/pq_orders?id=in.(${orders.map((o) => o.id).join(',')})`, { method: 'DELETE', headers })
      }
      await fetch(`${supabaseUrl}/rest/v1/pq_shops?id=eq.${shop.id}`, { method: 'PATCH', headers, body: JSON.stringify({ is_published: false }) })
    }
  })

  test('seller creates/updates a shop, a customer submits a quote, seller manages it end to end', async ({
    page,
    context,
    browser,
    request,
  }) => {
    test.setTimeout(120_000)
    expect(supabaseUrl, 'VITE_SUPABASE_URL must be set in the environment running the live test').not.toBe('')
    expect(supabaseAnonKey, 'VITE_SUPABASE_ANON_KEY must be set in the environment running the live test').not.toBe('')

    const { email, password } = readTestCredentials()
    const session = await signInTestSeller(email, password)

    await context.addInitScript(
      ({ key, session }) => window.localStorage.setItem(key, JSON.stringify(session)),
      { key: storageKey, session },
    )

    // ---- Seller: create-or-update the shop via the real dashboard UI ----
    await page.goto('/dashboard')

    const onboardingHeading = page.getByRole('heading', { name: /set up your quote page/i })
    const settingsTabButton = page.getByRole('tab', { name: 'Shop settings' })
    await Promise.race([
      onboardingHeading.waitFor({ state: 'visible', timeout: 30_000 }),
      settingsTabButton.waitFor({ state: 'visible', timeout: 30_000 }),
    ])

    if (await onboardingHeading.isVisible().catch(() => false)) {
      await page.locator('#shop_name').fill(SHOP_NAME)
      await page.locator('#shop_slug').fill('')
      await page.locator('#shop_slug').fill(SLUG)
      await expect(page.getByText(/available\./i)).toBeVisible({ timeout: 15_000 })
      await page.getByRole('button', { name: 'Next' }).click() // -> Materials
      await page.getByRole('button', { name: 'Next' }).click() // -> Pricing
      await page.getByRole('button', { name: 'Next' }).click() // -> Shipping
      await page.getByRole('button', { name: 'Next' }).click() // -> Review & publish
      await page.getByRole('button', { name: /publish my shop/i }).click()
      await expect(page.getByRole('tab', { name: 'Inbox' })).toBeVisible({ timeout: 20_000 })
      await settingsTabButton.click()
    } else {
      await settingsTabButton.click()
      await page.locator('#s_name').fill(SHOP_NAME)
      await page.locator('#s_slug').fill(SLUG)
      const publishedCheckbox = page.getByLabel(/published \(visible to customers\)/i)
      if (!(await publishedCheckbox.isChecked())) await publishedCheckbox.check()
    }

    // ---- Seller: set a brand color, add a custom material, and confirm a rush + layer-height choice exist ----
    await page.locator('#s_brand_color').fill(BRAND_COLOR)
    await page.getByRole('button', { name: '+ Add material' }).click()
    const newMaterialName = page.locator('fieldset').last().locator('input[type=text]').first()
    await newMaterialName.fill(CUSTOM_MATERIAL_NAME)
    const newMaterialPrice = page.locator('fieldset').last().locator('.field', { has: page.locator('label', { hasText: '$ / kg' }) }).locator('input')
    await newMaterialPrice.fill('28')
    const newMaterialDensity = page.locator('fieldset').last().locator('.field', { has: page.locator('label', { hasText: 'Density g/cm³' }) }).locator('input')
    await newMaterialDensity.fill('1.24')
    await expect(page.getByText(/turnaround options/i)).toBeVisible()
    await expect(page.getByText(/layer height choices/i)).toBeVisible()

    await page.getByRole('button', { name: /save settings/i }).click()
    await expect(page.getByText('Saved.')).toBeVisible({ timeout: 15_000 })

    // ---- Customer: submit a real quote request from a fresh, unauthenticated context ----
    const customerContext = await browser.newContext()
    const customerPage = await customerContext.newPage()
    const customerCsp = watchForCsp(customerPage)
    await customerCsp.installCspListener()
    await customerPage.goto(`/s/${SLUG}`)
    await expect(customerPage.getByRole('heading', { name: SHOP_NAME })).toBeVisible({ timeout: 20_000 })

    // The shop's brand color should drive the primary button background.
    await expect(customerPage.getByRole('button', { name: /send quote request/i })).toHaveCSS('background-color', 'rgb(15, 118, 110)')

    await customerPage.setInputFiles('input[type=file]', FIXTURE_PATH)
    await expect(customerPage.locator('.price-box .amount')).toBeVisible({ timeout: 20_000 })
    // Worker parse + three.js viewer must work under the deployed CSP (worker-src/blob:).
    await expect(customerPage.locator('.viewer-canvas-host canvas')).toBeVisible({ timeout: 20_000 })
    await expect(customerPage.getByText('8.00 cm³')).toBeVisible()

    // The custom material and its rush/layer-height options must be selectable.
    await customerPage.locator('#material').selectOption({ label: CUSTOM_MATERIAL_NAME })
    await customerPage.locator('#turnaround').selectOption('rush')
    await customerPage.locator('#layer_height').selectOption('0.12')

    await customerPage.locator('#customer_name').fill(CUSTOMER_NAME)
    await customerPage.locator('#customer_email').fill(CUSTOMER_EMAIL)
    await customerPage.getByRole('button', { name: /send quote request/i }).click()
    await expect(customerPage.getByRole('heading', { name: /request sent/i })).toBeVisible({ timeout: 30_000 })
    await customerCsp.assertNoCspViolations()
    await customerContext.close()

    // ---- Seller: find the new order in the inbox ----
    await page.getByRole('tab', { name: 'Inbox' }).click()
    await page.getByRole('button', { name: 'Refresh' }).click()
    const orderCard = page.getByRole('button', { name: new RegExp(CUSTOMER_NAME) }).first()
    await expect(orderCard).toBeVisible({ timeout: 20_000 })
    await orderCard.click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    // The seller's 3D preview is fetched via a signed URL and rendered in the same viewer.
    await expect(dialog.locator('canvas')).toBeVisible({ timeout: 20_000 })
    await expect(dialog.getByText(/could not load the 3d preview/i)).toHaveCount(0)
    await expect(dialog.getByRole('button', { name: 'new', exact: true })).toHaveAttribute('aria-pressed', 'true')
    // The customer's material/turnaround/layer-height choices must show in the order detail.
    await expect(dialog.getByText(CUSTOM_MATERIAL_NAME)).toBeVisible()
    await expect(dialog.getByText(/rush/i)).toBeVisible()
    await expect(dialog.getByText('0.12 mm')).toBeVisible()

    // ---- Seller: quote the order and verify the download link works ----
    await dialog.getByRole('button', { name: 'quoted', exact: true }).click()
    await expect(dialog.getByRole('button', { name: 'quoted', exact: true })).toHaveAttribute('aria-pressed', 'true')

    await dialog.locator('#quoted_price').fill('15')
    await dialog.getByRole('button', { name: /save price & notes/i }).click()
    await expect(dialog.getByText(/could not save/i)).toHaveCount(0)

    const downloadLink = dialog.getByRole('link', { name: /download file/i })
    await expect(downloadLink).toBeVisible({ timeout: 15_000 })
    const href = await downloadLink.getAttribute('href')
    expect(href).toBeTruthy()
    const downloadResponse = await request.get(href!)
    expect(downloadResponse.ok()).toBe(true)

    // ---- Seller: delete the order (and its file) to leave things clean ----
    page.once('dialog', (d) => d.accept())
    await dialog.getByRole('button', { name: /delete order/i }).click()
    await expect(dialog).toBeHidden({ timeout: 15_000 })
    await expect(page.getByRole('button', { name: new RegExp(CUSTOMER_NAME) })).toHaveCount(0)

    // ---- Seller: leave the shop in place but unpublished, so the environment stays clean ----
    await page.getByRole('tab', { name: 'Shop settings' }).click()
    const publishedCheckbox = page.getByLabel(/published \(visible to customers\)/i)
    if (await publishedCheckbox.isChecked()) await publishedCheckbox.uncheck()
    await page.getByRole('button', { name: /save settings/i }).click()
    await expect(page.getByText('Saved.')).toBeVisible({ timeout: 15_000 })
  })

  test('public pages render on the real backend without console/CSP errors (read-only)', async ({ page }) => {
    const csp = watchForCsp(page)
    await csp.installCspListener()
    await page.goto('/')
    await expect(page.getByRole('heading', { name: /stop pricing prints in your dms/i })).toBeVisible()
    await page.goto('/login')
    await expect(page.locator('input[type=email]')).toBeVisible()
    await page.goto('/privacy')
    await expect(page.getByRole('heading', { name: 'Privacy' })).toBeVisible()
    await page.goto('/s/example')
    await expect(page.getByRole('heading', { name: 'Example Print Co.' })).toBeVisible()
    await page.goto('/s/this-shop-does-not-exist-xyz')
    await expect(page.getByRole('heading', { name: /page not found/i })).toBeVisible({ timeout: 20_000 })
    // The unpublished smoke-test shop must not be visible to anonymous visitors.
    await page.goto(`/s/${SLUG}`)
    await expect(page.getByRole('heading', { name: /page not found/i })).toBeVisible({ timeout: 20_000 })
    await csp.assertNoCspViolations()
  })
})
