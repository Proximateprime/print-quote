import { expect, test } from '@playwright/test'

test.describe('Landing page', () => {
  test('renders the hero and how-it-works sections', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: /your 3d-print quote link/i })).toBeVisible()
    await expect(page.getByRole('heading', { name: /how it works/i })).toBeVisible()
    await expect(page.getByText(/set your pricing/i)).toBeVisible()
    await expect(page.getByText(/share your link/i)).toBeVisible()
    await expect(page.getByText(/get priced requests/i)).toBeVisible()
  })

  test('the primary CTA navigates to /login', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('link', { name: /create your quote page/i }).click()
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { name: /sign in to your dashboard/i })).toBeVisible()
  })

  test('the seller login link in the header works', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('link', { name: /seller login/i }).click()
    await expect(page).toHaveURL(/\/login$/)
  })
})
