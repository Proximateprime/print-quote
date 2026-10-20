import { expect, test } from '@playwright/test'
import { injectOwnerSession, makeOrder, mockOwnerShop, mockStorageUploads, TEST_SHOP } from './mocks'

test.describe('Dashboard', () => {
  test('redirects to /login when there is no session', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login$/)
  })

  test('shows the inbox with mocked orders and sends a PATCH on status change', async ({ page }) => {
    await injectOwnerSession(page)
    await mockOwnerShop(page, TEST_SHOP)
    await mockStorageUploads(page)

    const order = makeOrder()
    await page.route('**/rest/v1/pq_orders**', async (route) => {
      const req = route.request()
      if (req.method() === 'GET') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([order]) })
      } else if (req.method() === 'PATCH') {
        const body = req.postDataJSON() as Record<string, unknown>
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ ...order, ...body }]) })
      } else {
        await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
      }
    })

    await page.goto('/dashboard')

    await expect(page.getByRole('heading', { name: TEST_SHOP.name })).toBeVisible()
    await expect(page.getByText('Jane Doe')).toBeVisible()
    await expect(page.getByText('All (1)')).toBeVisible()
    await expect(page.getByText('New (1)')).toBeVisible()

    await page.getByText('Jane Doe').click()
    await expect(page.getByRole('dialog')).toBeVisible()

    const [patchReq] = await Promise.all([
      page.waitForRequest((req) => req.url().includes('/rest/v1/pq_orders') && req.method() === 'PATCH'),
      page.getByRole('dialog').getByRole('button', { name: 'quoted' }).click(),
    ])
    const body = patchReq.postDataJSON() as Record<string, unknown>
    expect(body.status).toBe('quoted')
  })

  test('shows an empty state with a copyable link when there are no orders yet', async ({ page }) => {
    await injectOwnerSession(page)
    await mockOwnerShop(page, TEST_SHOP)
    await page.route('**/rest/v1/pq_orders**', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    })

    await page.goto('/dashboard')
    await expect(page.getByText(/share your link to get your first one/i)).toBeVisible()
    await expect(page.getByText(`${new URL(page.url()).origin}/s/test-shop`)).toBeVisible()
    await expect(page.getByRole('link', { name: /view the example shop/i })).toHaveAttribute('href', '/s/example')
  })
})
