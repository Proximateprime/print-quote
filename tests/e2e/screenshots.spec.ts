/**
 * Captures README/status screenshots with mocked Supabase data (deterministic, no real backend).
 * Only runs when SHOTS=1, and only under the "desktop" project (it sets its own viewports per
 * shot, so running it twice under both projects would just race on the same output files).
 *   SHOTS=1 npx playwright test tests/e2e/screenshots.spec.ts --project=desktop
 * Output: ./screenshots/after/*.png
 */
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { injectOwnerSession, makeOrder, mockOwnerShop, mockPublicShop, mockStorageUploads, TEST_SHOP } from './mocks'

test.skip(!process.env.SHOTS, 'Set SHOTS=1 to capture screenshots.')

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Screenshots only need to run once, under the desktop project.')
})

const DESKTOP = { width: 1366, height: 900 }
const MOBILE = { width: 390, height: 844 }
const DIR = 'screenshots/after'

async function quoteFlow(page: Page, slug = 'test-shop') {
  await page.route('**/rest/v1/pq_orders**', (route) =>
    route.fulfill({ status: route.request().method() === 'POST' ? 201 : 200, contentType: 'application/json', body: route.request().method() === 'POST' ? '' : '[]' }),
  )
  await page.goto(`/s/${slug}`)
  await page.setInputFiles('input[type=file]', 'tests/fixtures/sphere-r10mm.stl')
  await expect(page.locator('.viewer-canvas-host canvas')).toBeVisible({ timeout: 10_000 })
  await expect(page.locator('.price-box .amount')).toBeVisible()
  await page.locator('#customer_name').fill('Jane Doe')
  await page.locator('#customer_email').fill('jane@example.com')
  await page.waitForTimeout(800)
}

test('desktop landing', async ({ page }) => {
  await page.setViewportSize(DESKTOP)
  await page.goto('/')
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${DIR}/desktop-landing.png`, fullPage: true })
})

test('mobile landing', async ({ page }) => {
  await page.setViewportSize(MOBILE)
  await page.goto('/')
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${DIR}/mobile-landing.png`, fullPage: false })
})

test('desktop login', async ({ page }) => {
  await page.setViewportSize(DESKTOP)
  await page.goto('/login')
  await page.screenshot({ path: `${DIR}/desktop-login.png`, fullPage: true })
})

test('mobile login', async ({ page }) => {
  await page.setViewportSize(MOBILE)
  await page.goto('/login')
  await page.screenshot({ path: `${DIR}/mobile-login.png`, fullPage: true })
})

test('desktop example shop with model + price', async ({ page }) => {
  await page.setViewportSize(DESKTOP)
  await mockStorageUploads(page)
  await quoteFlow(page, 'example')
  await page.screenshot({ path: `${DIR}/desktop-example-shop.png`, fullPage: true })
})

test('mobile example shop with model + price', async ({ page }) => {
  await page.setViewportSize(MOBILE)
  await mockStorageUploads(page)
  await quoteFlow(page, 'example')
  await page.screenshot({ path: `${DIR}/mobile-example-shop.png`, fullPage: true })
})

test('desktop quote page + mobile confirmation', async ({ page }) => {
  await page.setViewportSize(DESKTOP)
  await mockPublicShop(page, TEST_SHOP)
  await mockStorageUploads(page)
  await quoteFlow(page)
  await page.screenshot({ path: `${DIR}/desktop-quote-page.png`, fullPage: true })
})

test('mobile quote page + confirmation', async ({ page }) => {
  await page.setViewportSize(MOBILE)
  await mockPublicShop(page, TEST_SHOP)
  await mockStorageUploads(page)
  await quoteFlow(page)
  await page.screenshot({ path: `${DIR}/mobile-quote-page.png`, fullPage: true })
  await page.getByRole('button', { name: /send quote request/i }).click()
  await expect(page.getByRole('heading', { name: /request sent/i })).toBeVisible()
  await page.screenshot({ path: `${DIR}/mobile-confirmation.png`, fullPage: true })
})

test('desktop dashboard inbox + order detail', async ({ page }) => {
  await page.setViewportSize(DESKTOP)
  await injectOwnerSession(page)
  await mockOwnerShop(page, TEST_SHOP)
  await mockStorageUploads(page)
  const orders = [
    makeOrder(),
    makeOrder({ id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', customer_name: 'Sam Rivera', customer_email: 'sam@example.com', material: 'PETG', color: 'Clear', quantity: 5, status: 'quoted', quoted_price: 42.5, created_at: '2025-12-31T09:30:00.000Z' }),
  ]
  await page.route('**/rest/v1/pq_orders**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(orders) }),
  )
  const stl = readFileSync('tests/fixtures/cube20mm-binary.stl')
  await page.route('**/storage/v1/object/sign/**', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ signedURL: '/object/sign/pq-models/model.stl?token=fake' }) })
      : route.fulfill({ status: 200, contentType: 'application/octet-stream', body: stl }),
  )
  await page.goto('/dashboard')
  await expect(page.getByText('Jane Doe')).toBeVisible()
  await page.screenshot({ path: `${DIR}/desktop-dashboard-inbox.png`, fullPage: true })
  await page.getByText('Jane Doe').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${DIR}/desktop-order-detail.png` })
})

test('desktop dashboard settings: brand, materials, customer options', async ({ page }) => {
  await page.setViewportSize(DESKTOP)
  await injectOwnerSession(page)
  await mockOwnerShop(page, TEST_SHOP)
  await page.route('**/rest/v1/pq_orders**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }))
  await page.goto('/dashboard')
  await page.getByRole('tab', { name: 'Shop settings' }).click()
  await expect(page.getByLabel('Brand color picker')).toBeVisible()
  await page.screenshot({ path: `${DIR}/desktop-settings-brand.png` })
  await page.locator('h3:has-text("Materials")').scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${DIR}/desktop-settings-materials.png` })
  await page.locator('h3:has-text("What customers see")').scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${DIR}/desktop-settings-customer-fields.png` })
})

test('mobile dashboard share tab (QR code)', async ({ page }) => {
  await page.setViewportSize(MOBILE)
  await injectOwnerSession(page)
  await mockOwnerShop(page, TEST_SHOP)
  await page.route('**/rest/v1/pq_orders**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  )
  await page.goto('/dashboard')
  await page.getByRole('tab', { name: 'Share' }).click()
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${DIR}/mobile-dashboard-share.png`, fullPage: true })
})

test('desktop + mobile 404', async ({ page }) => {
  await page.setViewportSize(DESKTOP)
  await page.goto('/this-page-does-not-exist')
  await page.screenshot({ path: `${DIR}/desktop-404.png` })
  await page.setViewportSize(MOBILE)
  await page.screenshot({ path: `${DIR}/mobile-404.png` })
})
