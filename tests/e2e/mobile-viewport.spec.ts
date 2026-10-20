import { expect, test } from '@playwright/test'
import { injectOwnerSession, mockOwnerShop, mockPublicShop, mockStorageUploads, TEST_SHOP } from './mocks'

test.use({ viewport: { width: 375, height: 812 } })

async function expectNoHorizontalOverflow(page: import('@playwright/test').Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 1) // +1 to tolerate sub-pixel rounding
}

test.describe('375x812 mobile viewport', () => {
  test('/ has no horizontal overflow', async ({ page }) => {
    await page.goto('/')
    await expectNoHorizontalOverflow(page)
  })

  test('/s/test-shop has no horizontal overflow', async ({ page }) => {
    await mockPublicShop(page, TEST_SHOP)
    await mockStorageUploads(page)
    await page.goto('/s/test-shop')
    await expectNoHorizontalOverflow(page)
    await page.setInputFiles('input[type=file]', 'tests/fixtures/cube20mm-binary.stl')
    await expect(page.locator('.price-box .amount')).toBeVisible({ timeout: 10_000 })
    await expectNoHorizontalOverflow(page)
  })

  test('/dashboard has no horizontal overflow', async ({ page }) => {
    await injectOwnerSession(page)
    await mockOwnerShop(page, TEST_SHOP)
    await page.route('**/rest/v1/pq_orders**', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    })
    await page.goto('/dashboard')
    await expect(page.getByRole('heading', { name: TEST_SHOP.name })).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })
})
