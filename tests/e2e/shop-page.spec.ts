import { expect, test } from '@playwright/test'
import { mockPublicShop, mockStorageUploads, TEST_SHOP } from './mocks'

test.describe('Public shop quote page', () => {
  test.beforeEach(async ({ page }) => {
    await mockPublicShop(page, TEST_SHOP)
    await mockStorageUploads(page)
  })

  test('shows shop header and an empty-state prompt before any upload', async ({ page }) => {
    await page.goto('/s/test-shop')
    await expect(page.getByRole('heading', { name: '3D Solutions' })).toBeVisible()
    await expect(page.getByText(TEST_SHOP.tagline)).toBeVisible()
    await expect(page.getByText(/drop your stl or 3mf here/i)).toBeVisible()
    await expect(page.getByRole('button', { name: /send quote request/i })).toBeDisabled()
  })

  test('uploading a model shows the 3D viewer, volume and a price range that reacts to quantity', async ({ page }) => {
    await page.goto('/s/test-shop')
    await page.setInputFiles('input[type=file]', 'tests/fixtures/cube20mm-binary.stl')

    // Viewer canvas should mount once a mesh is loaded.
    await expect(page.locator('.viewer-canvas-host canvas')).toBeVisible({ timeout: 10_000 })

    await expect(page.getByText('8.00 cm³')).toBeVisible()
    await expect(page.getByText('20 × 20 × 20 mm')).toBeVisible()

    const priceBox = page.locator('.price-box .amount')
    await expect(priceBox).toBeVisible()
    const initialPrice = await priceBox.textContent()

    // Use a large quantity so the total clearly clears the shop's $10 minimum-order clamp
    // (at qty 1-10 this tiny calibration cube is clamped to min_order, so the price wouldn't move).
    await page.locator('#quantity').fill('50')
    await page.locator('#quantity').dispatchEvent('input')
    await expect.poll(async () => priceBox.textContent()).not.toBe(initialPrice)

    const submitButton = page.getByRole('button', { name: /send quote request/i })
    await expect(submitButton).toBeEnabled()
  })

  test('unknown slug shows a friendly 404', async ({ page }) => {
    await mockPublicShop(page, null)
    await page.goto('/s/does-not-exist')
    await expect(page.getByRole('heading', { name: /page not found/i })).toBeVisible()
  })
})
