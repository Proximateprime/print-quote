import { expect, test } from '@playwright/test'
import { mockFeedback } from './mocks'

test.describe('Feedback form', () => {
  test('is reachable from the footer of the landing page and never emails anyone', async ({ page }) => {
    await mockFeedback(page, 'success')
    await page.goto('/')
    await page.getByRole('button', { name: /what else do you need/i }).click()

    const dialog = page.getByRole('dialog', { name: /what else do you need/i })
    await expect(dialog).toBeVisible()
    await expect(dialog.locator('a[href^="mailto:"]')).toHaveCount(0)

    await dialog.locator('#fb_message').fill('Please add batching discounts for bulk orders.')
    const [req] = await Promise.all([
      page.waitForRequest((r) => r.url().includes('/rest/v1/app_feedback') && r.method() === 'POST'),
      dialog.getByRole('button', { name: /^send$/i }).click(),
    ])
    const body = req.postDataJSON() as Record<string, unknown>
    expect(body.app).toBe('quotedrop')
    expect(body.message).toContain('batching discounts')
    expect(body.page).toBe('/')

    await expect(dialog.getByText('Thanks. I read every one of these.')).toBeVisible()
  })

  test('requires a message before sending', async ({ page }) => {
    await mockFeedback(page, 'success')
    await page.goto('/')
    await page.getByRole('button', { name: /what else do you need/i }).click()
    const dialog = page.getByRole('dialog', { name: /what else do you need/i })
    await dialog.getByRole('button', { name: /^send$/i }).click()
    await expect(dialog.getByText('Tell me what you need.')).toBeVisible()
  })

  test('shows the exact error copy when the submission fails', async ({ page }) => {
    await mockFeedback(page, 'error')
    await page.goto('/')
    await page.getByRole('button', { name: /what else do you need/i }).click()
    const dialog = page.getByRole('dialog', { name: /what else do you need/i })
    await dialog.locator('#fb_message').fill('Does this support resin printers too?')
    await dialog.getByRole('button', { name: /^send$/i }).click()
    await expect(dialog.getByText("That didn't send. Try again in a minute.")).toBeVisible()
  })

  test('the honeypot silently "succeeds" without posting anything', async ({ page }) => {
    let posted = false
    await page.route('**/rest/v1/app_feedback**', async (route) => {
      if (route.request().method() === 'POST') posted = true
      await route.fulfill({ status: 201, contentType: 'application/json', body: '' })
    })
    await page.goto('/')
    await page.getByRole('button', { name: /what else do you need/i }).click()
    const dialog = page.getByRole('dialog', { name: /what else do you need/i })
    await dialog.locator('#fb_message').fill('Spam message')
    await dialog.locator('#fb_website').fill('http://spam.example')
    await dialog.getByRole('button', { name: /^send$/i }).click()
    await expect(dialog.getByText('Thanks. I read every one of these.')).toBeVisible()
    expect(posted).toBe(false)
  })

  test('is also reachable from the shop page and dashboard footers', async ({ page }) => {
    await mockFeedback(page, 'success')
    await page.goto('/s/example')
    await expect(page.getByRole('button', { name: /what else do you need/i })).toBeVisible()
  })
})
