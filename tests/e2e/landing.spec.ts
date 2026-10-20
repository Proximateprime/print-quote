import { expect, test } from '@playwright/test'

test.describe('Landing page', () => {
  test('renders the hero and how-it-works sections', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: /stop pricing prints in your dms/i })).toBeVisible()
    await expect(page.getByRole('heading', { name: /how it works/i })).toBeVisible()
    await expect(page.getByText(/enter your costs/i)).toBeVisible()
    await expect(page.getByText(/share your link/i)).toBeVisible()
    await expect(page.getByText(/review and reply/i)).toBeVisible()
  })

  test('the primary CTA navigates to /login', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('link', { name: /set up my quote page/i }).first().click()
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { name: /sign in to quotedrop/i })).toBeVisible()
  })

  test('the seller login link in the header works', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('link', { name: /seller login/i }).click()
    await expect(page).toHaveURL(/\/login$/)
  })

  test('the example-shop link works and does not claim real stats', async ({ page }) => {
    await page.goto('/')
    const bodyText = await page.locator('body').innerText()
    expect(bodyText).not.toMatch(/\$\d+\.\d{2}\s*[–-]\s*\$\d+\.\d{2}/)
    await page.getByRole('link', { name: /try the example shop/i }).first().click()
    await expect(page).toHaveURL(/\/s\/example$/)
    await expect(page.getByText(/example shop/i).first()).toBeVisible()
  })
})
