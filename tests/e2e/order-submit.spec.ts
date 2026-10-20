import { expect, test } from '@playwright/test'
import { mockPublicShop, mockStorageUploads, TEST_SHOP } from './mocks'

async function uploadAndFillOptions(page: import('@playwright/test').Page) {
  await page.goto('/s/test-shop')
  await page.setInputFiles('input[type=file]', 'tests/fixtures/cube20mm-binary.stl')
  await expect(page.locator('.price-box .amount')).toBeVisible({ timeout: 10_000 })
}

test.describe('Submitting a quote request', () => {
  test.beforeEach(async ({ page }) => {
    await mockPublicShop(page, TEST_SHOP)
    await mockStorageUploads(page)
  })

  test('shows validation errors for missing contact details, then succeeds once fixed', async ({ page }) => {
    let orderPosted = false
    await page.route('**/rest/v1/pq_orders**', async (route) => {
      if (route.request().method() === 'POST') {
        orderPosted = true
        await route.fulfill({ status: 201, contentType: 'application/json', body: '' })
      } else {
        await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
      }
    })

    await uploadAndFillOptions(page)

    const submitButton = page.getByRole('button', { name: /send quote request/i })
    await submitButton.click()

    await expect(page.getByText(/enter a valid email address/i)).toBeVisible()
    await expect(page.getByText(/name must be/i)).toBeVisible()
    expect(orderPosted).toBe(false)

    await page.locator('#customer_name').fill('Jane Doe')
    await page.locator('#customer_email').fill('jane@example.com')

    const [uploadReq, orderReq] = await Promise.all([
      page.waitForRequest((req) => req.url().includes('/storage/v1/object/pq-models/') && req.method() === 'POST'),
      page.waitForRequest((req) => req.url().includes('/rest/v1/pq_orders') && req.method() === 'POST'),
      submitButton.click(),
    ])

    expect(uploadReq.url()).toContain(`${TEST_SHOP.id}/`)

    const body = orderReq.postDataJSON() as Record<string, unknown>
    expect(body.shop_id).toBe(TEST_SHOP.id)
    expect(String(body.file_path)).toMatch(new RegExp(`^${TEST_SHOP.id}/`))
    expect(body.quantity).toBe(1)
    expect(typeof body.est_price_low).toBe('number')
    expect(typeof body.est_price_high).toBe('number')

    await expect(page.getByRole('heading', { name: /request sent/i })).toBeVisible()
    await expect(page.getByText(/estimate/i)).toBeVisible()
  })

  test('a rate-limit error from the server shows a friendly message, not the raw code', async ({ page }) => {
    await page.route('**/rest/v1/pq_orders**', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'rate_limited: too many quote requests, try again later', code: 'P0001' }),
        })
      } else {
        await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
      }
    })

    await uploadAndFillOptions(page)
    await page.locator('#customer_name').fill('Jane Doe')
    await page.locator('#customer_email').fill('jane@example.com')
    await page.getByRole('button', { name: /send quote request/i }).click()

    const errorBanner = page.getByRole('alert')
    await expect(errorBanner).toContainText(/too many quote requests/i)
    await expect(errorBanner).not.toContainText(/rate_limited:/)
  })
})
