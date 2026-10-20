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

test.describe('Live smoke test (real Supabase backend)', () => {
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
      await expect(page.getByText(/available!/i)).toBeVisible({ timeout: 15_000 })
      await page.getByRole('button', { name: 'Next' }).click() // -> Materials
      await page.getByRole('button', { name: 'Next' }).click() // -> Pricing
      await page.getByRole('button', { name: 'Next' }).click() // -> Shipping
      await page.getByRole('button', { name: 'Next' }).click() // -> Review & publish
      await page.getByRole('button', { name: /publish my shop/i }).click()
      await expect(page.getByRole('tab', { name: 'Inbox' })).toBeVisible({ timeout: 20_000 })
    } else {
      await settingsTabButton.click()
      await page.locator('#s_name').fill(SHOP_NAME)
      await page.locator('#s_slug').fill(SLUG)
      const publishedCheckbox = page.getByLabel(/published \(visible to customers\)/i)
      if (!(await publishedCheckbox.isChecked())) await publishedCheckbox.check()
      await page.getByRole('button', { name: /save settings/i }).click()
      await expect(page.getByText('Saved!')).toBeVisible({ timeout: 15_000 })
    }

    // ---- Customer: submit a real quote request from a fresh, unauthenticated context ----
    const customerContext = await browser.newContext()
    const customerPage = await customerContext.newPage()
    await customerPage.goto(`/s/${SLUG}`)
    await expect(customerPage.getByRole('heading', { name: SHOP_NAME })).toBeVisible({ timeout: 20_000 })

    await customerPage.setInputFiles('input[type=file]', FIXTURE_PATH)
    await expect(customerPage.locator('.price-box .amount')).toBeVisible({ timeout: 20_000 })

    await customerPage.locator('#customer_name').fill(CUSTOMER_NAME)
    await customerPage.locator('#customer_email').fill(CUSTOMER_EMAIL)
    await customerPage.getByRole('button', { name: /send quote request/i }).click()
    await expect(customerPage.getByRole('heading', { name: /request sent/i })).toBeVisible({ timeout: 30_000 })
    await customerContext.close()

    // ---- Seller: find the new order in the inbox ----
    await page.getByRole('tab', { name: 'Inbox' }).click()
    await page.getByRole('button', { name: 'Refresh' }).click()
    const orderCard = page.getByRole('button', { name: new RegExp(CUSTOMER_NAME) }).first()
    await expect(orderCard).toBeVisible({ timeout: 20_000 })
    await orderCard.click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'new', exact: true })).toHaveAttribute('aria-pressed', 'true')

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
    await expect(page.getByText('Saved!')).toBeVisible({ timeout: 15_000 })
  })
})
