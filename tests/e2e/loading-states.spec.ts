import { expect, test } from '@playwright/test'
import { injectOwnerSession, makeOrder, mockStorageUploads, TEST_SHOP } from './mocks'

function json(status: number, body: unknown) {
  return { status, contentType: 'application/json', body: JSON.stringify(body) }
}

test.describe('Shop page loading/empty/error', () => {
  test('a slow backend shows a skeleton, then the shop', async ({ page }) => {
    await page.route('**/rest/v1/pq_shops**', async (route) => {
      await new Promise((r) => setTimeout(r, 600))
      await route.fulfill(json(200, [TEST_SHOP]))
    })
    await page.goto('/s/test-shop')
    await expect(page.locator('.skeleton').first()).toBeVisible()
    await expect(page.getByRole('heading', { name: TEST_SHOP.name })).toBeVisible({ timeout: 10_000 })
  })

  test('a failing backend shows a human error with a working Retry button', async ({ page }) => {
    let callCount = 0
    await page.route('**/rest/v1/pq_shops**', async (route) => {
      callCount += 1
      if (callCount === 1) {
        await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'internal error' }) })
      } else {
        await route.fulfill(json(200, [TEST_SHOP]))
      }
    })
    await page.goto('/s/test-shop')
    await expect(page.getByRole('heading', { name: /having trouble loading/i })).toBeVisible()
    await page.getByRole('button', { name: /retry/i }).click()
    await expect(page.getByRole('heading', { name: TEST_SHOP.name })).toBeVisible()
  })
})

test.describe('Dashboard loading/error', () => {
  test('a slow shop lookup shows a skeleton, then the dashboard', async ({ page }) => {
    await injectOwnerSession(page)
    await page.route('**/rest/v1/pq_shops**', async (route) => {
      await new Promise((r) => setTimeout(r, 600))
      await route.fulfill(json(200, [TEST_SHOP]))
    })
    await page.route('**/rest/v1/pq_orders**', (route) => route.fulfill(json(200, [])))
    await page.goto('/dashboard')
    await expect(page.locator('.skeleton').first()).toBeVisible()
    await expect(page.getByRole('heading', { name: TEST_SHOP.name })).toBeVisible({ timeout: 10_000 })
  })

  test('a failing shop lookup shows a human error with a working Retry button', async ({ page }) => {
    await injectOwnerSession(page)
    let callCount = 0
    await page.route('**/rest/v1/pq_shops**', async (route) => {
      callCount += 1
      if (callCount === 1) {
        await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'internal error' }) })
      } else {
        await route.fulfill(json(200, [TEST_SHOP]))
      }
    })
    await page.route('**/rest/v1/pq_orders**', (route) => route.fulfill(json(200, [])))
    await page.goto('/dashboard')
    await expect(page.getByText("Your shop didn't load.")).toBeVisible()
    await page.getByRole('button', { name: /retry/i }).click()
    await expect(page.getByRole('heading', { name: TEST_SHOP.name })).toBeVisible()
  })
})

test.describe('Inbox loading/empty/error', () => {
  async function gotoDashboard(page: import('@playwright/test').Page) {
    await injectOwnerSession(page)
    await page.route('**/rest/v1/pq_shops**', (route) => {
      const method = route.request().method()
      return route.fulfill(json(200, method === 'GET' ? [TEST_SHOP] : [TEST_SHOP]))
    })
  }

  test('a slow orders fetch shows a skeleton, then the list', async ({ page }) => {
    await gotoDashboard(page)
    await page.route('**/rest/v1/pq_orders**', async (route) => {
      if (route.request().method() !== 'GET') return route.fulfill(json(200, []))
      await new Promise((r) => setTimeout(r, 600))
      await route.fulfill(json(200, [makeOrder()]))
    })
    await page.goto('/dashboard')
    await expect(page.locator('.skeleton').first()).toBeVisible()
    await expect(page.getByText('Jane Doe')).toBeVisible({ timeout: 10_000 })
  })

  test('an empty inbox shows a clear empty state with a primary action and an example link', async ({ page }) => {
    await gotoDashboard(page)
    await page.route('**/rest/v1/pq_orders**', (route) => route.fulfill(json(200, [])))
    await page.goto('/dashboard')
    await expect(page.getByText(/no requests yet\. share your link to get your first one\./i)).toBeVisible()
    await expect(page.getByRole('button', { name: /copy link/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /view the example shop/i })).toHaveAttribute('href', '/s/example')
  })

  test('a failing orders fetch shows a human error with a working Retry button', async ({ page }) => {
    await gotoDashboard(page)
    let callCount = 0
    await page.route('**/rest/v1/pq_orders**', async (route) => {
      if (route.request().method() !== 'GET') return route.fulfill(json(200, []))
      callCount += 1
      if (callCount === 1) {
        await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'internal error' }) })
      } else {
        await route.fulfill(json(200, [makeOrder()]))
      }
    })
    await page.goto('/dashboard')
    await expect(page.getByText('Could not load your inbox right now.')).toBeVisible()
    await page.getByRole('button', { name: /retry/i }).click()
    await expect(page.getByText('Jane Doe')).toBeVisible()
  })
})

test.describe('Example-shop preview is always reachable as a fallback', () => {
  test('works without any backend at all', async ({ page }) => {
    await mockStorageUploads(page)
    await page.goto('/s/example')
    await expect(page.getByRole('heading', { name: 'Example Print Co.' })).toBeVisible()
  })
})
