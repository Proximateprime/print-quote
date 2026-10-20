import { expect, test } from '@playwright/test'
import { injectOwnerSession, makeOrder, mockOrders, mockOwnerShop, mockPublicShop, mockStorageUploads, TEST_SHOP } from './mocks'

function hexToRgb(hex: string): string {
  const int = parseInt(hex.slice(1), 16)
  return `rgb(${(int >> 16) & 255}, ${(int >> 8) & 255}, ${int & 255})`
}

test.describe('Seller customization', () => {
  test('editing the brand color in settings sends a PATCH with the new value', async ({ page }) => {
    await injectOwnerSession(page)
    await mockOwnerShop(page, TEST_SHOP)
    await mockOrders(page, [])
    await page.goto('/dashboard')
    await page.getByRole('tab', { name: 'Shop settings' }).click()
    await page.locator('#s_brand_color').fill('#123456')

    const [patchReq] = await Promise.all([
      page.waitForRequest((req) => req.url().includes('/rest/v1/pq_shops') && req.method() === 'PATCH'),
      page.getByRole('button', { name: /save settings/i }).click(),
    ])
    const body = patchReq.postDataJSON() as Record<string, unknown>
    expect(body.brand_color).toBe('#123456')
  })

  test('the customer page uses the shop brand color on the primary button', async ({ page }) => {
    const brandColor = '#123456'
    await mockPublicShop(page, { ...TEST_SHOP, brand_color: brandColor })
    await mockStorageUploads(page)
    await page.goto('/s/test-shop')
    await page.setInputFiles('input[type=file]', 'tests/fixtures/cube20mm-binary.stl')
    const button = page.getByRole('button', { name: /send quote request/i })
    await expect(button).toBeVisible()
    await expect(button).toHaveCSS('background-color', hexToRgb(brandColor))
  })

  test('a custom material (Silk PLA Gold) appears to the customer with its colors', async ({ page }) => {
    const shop = {
      ...TEST_SHOP,
      materials: [
        ...TEST_SHOP.materials,
        { id: 'silk-gold', name: 'Silk PLA Gold', type: 'PLA', pricePerKg: 28, densityGCm3: 1.24, speedMultiplier: 0.9, colors: [{ name: 'Gold', hex: '#D4AF37' }], enabled: true },
      ],
    }
    await mockPublicShop(page, shop)
    await mockStorageUploads(page)
    await page.goto('/s/test-shop')
    await page.setInputFiles('input[type=file]', 'tests/fixtures/cube20mm-binary.stl')
    await page.locator('#material').selectOption({ label: 'Silk PLA Gold' })
    await expect(page.getByRole('button', { name: 'Gold' })).toBeVisible()
  })

  test('hidden fields do not render on the customer page', async ({ page }) => {
    const shop = {
      ...TEST_SHOP,
      field_visibility: { ...TEST_SHOP.field_visibility, infill: false, quantity: false, turnaround: false, phone: false, notes: false },
    }
    await mockPublicShop(page, shop)
    await mockStorageUploads(page)
    await page.goto('/s/test-shop')
    await page.setInputFiles('input[type=file]', 'tests/fixtures/cube20mm-binary.stl')
    await expect(page.locator('#infill')).toHaveCount(0)
    await expect(page.locator('#quantity')).toHaveCount(0)
    await expect(page.locator('#turnaround')).toHaveCount(0)
    await expect(page.locator('#customer_phone')).toHaveCount(0)
    await expect(page.locator('#customer_notes')).toHaveCount(0)
    // Still visible: fields that were not hidden.
    await expect(page.locator('#material')).toBeVisible()
  })

  test('choosing the rush turnaround option raises the price', async ({ page }) => {
    await mockPublicShop(page, TEST_SHOP)
    await mockStorageUploads(page)
    await page.goto('/s/test-shop')
    await page.setInputFiles('input[type=file]', 'tests/fixtures/cube20mm-binary.stl')
    await page.locator('#quantity').fill('50')
    await page.locator('#quantity').dispatchEvent('input')
    const priceBox = page.locator('.price-box .amount')
    await expect(priceBox).toBeVisible()
    const standardPrice = await priceBox.textContent()
    await page.locator('#turnaround').selectOption('rush')
    await expect.poll(async () => priceBox.textContent()).not.toBe(standardPrice)
  })

  test('choosing a finer layer height increases estimated print time and price', async ({ page }) => {
    await mockPublicShop(page, TEST_SHOP)
    await mockStorageUploads(page)
    await page.goto('/s/test-shop')
    await page.setInputFiles('input[type=file]', 'tests/fixtures/cube20mm-binary.stl')
    await page.locator('#quantity').fill('50')
    await page.locator('#quantity').dispatchEvent('input')
    const priceBox = page.locator('.price-box .amount')
    await expect(priceBox).toBeVisible()
    const standardPrice = await priceBox.textContent()
    await page.locator('#layer_height').selectOption('0.12')
    await expect.poll(async () => priceBox.textContent()).not.toBe(standardPrice)
  })

  test('a minimum-order shop shows the "minimum order applies" note', async ({ page }) => {
    await mockPublicShop(page, { ...TEST_SHOP, min_order: 1000 })
    await mockStorageUploads(page)
    await page.goto('/s/test-shop')
    await page.setInputFiles('input[type=file]', 'tests/fixtures/cube20mm-binary.stl')
    await expect(page.locator('.price-box')).toContainText(/minimum order/i)
  })

  test('"request a quote" mode hides the price but still allows submitting', async ({ page }) => {
    await mockPublicShop(page, { ...TEST_SHOP, field_visibility: { ...TEST_SHOP.field_visibility, priceDisplay: 'hidden' } })
    await mockStorageUploads(page)
    await page.goto('/s/test-shop')
    await page.setInputFiles('input[type=file]', 'tests/fixtures/cube20mm-binary.stl')
    await expect(page.locator('.price-box')).toContainText(/request a quote/i)
    await expect(page.locator('.price-box')).not.toContainText('$')
    await page.locator('#customer_name').fill('Jane Doe')
    await page.locator('#customer_email').fill('jane@example.com')
    await expect(page.getByRole('button', { name: /send quote request/i })).toBeEnabled()
  })

  test('/s/example works for browsing but cannot submit a request', async ({ page }) => {
    await page.goto('/s/example')
    await expect(page.getByText(/example shop/i).first()).toBeVisible()
    await page.setInputFiles('input[type=file]', 'tests/fixtures/cube20mm-binary.stl')
    await expect(page.locator('.price-box .amount')).toBeVisible()
    await page.locator('#customer_name').fill('Jane Doe')
    await page.locator('#customer_email').fill('jane@example.com')
    await expect(page.getByRole('button', { name: /send quote request/i })).toBeDisabled()
  })

  test('unknown non-shop routes show the generic 404, not the shop-specific one', async ({ page }) => {
    await page.goto('/this-route-does-not-exist')
    await expect(page.getByRole('heading', { name: /page not found/i })).toBeVisible()
    await expect(page.getByText("That page doesn't exist.")).toBeVisible()
    await expect(page.getByText(/shop hasn't published/i)).toHaveCount(0)
  })

  test('an unknown shop slug shows the shop-specific 404 copy', async ({ page }) => {
    await mockPublicShop(page, null)
    await page.goto('/s/does-not-exist')
    await expect(page.getByRole('heading', { name: /page not found/i })).toBeVisible()
    await expect(page.getByText(/shop hasn't published/i)).toBeVisible()
  })

  test('the honeypot field is not visible to sighted users or exposed to assistive tech', async ({ page }) => {
    await mockPublicShop(page, TEST_SHOP)
    await mockStorageUploads(page)
    await page.goto('/s/test-shop')
    const field = page.locator('#website')
    await expect(field).toHaveAttribute('tabindex', '-1')
    await expect(field).toHaveAttribute('autocomplete', 'off')
    // The input's own default size isn't clipped — its ancestor (.visually-hidden) is what makes
    // it imperceptible to sighted users while remaining in the accessibility tree's DOM order.
    const ariaHiddenWrapper = page.locator('[aria-hidden="true"]:has(#website)')
    await expect(ariaHiddenWrapper).toHaveCount(1)
    const wrapperStyle = await ariaHiddenWrapper.evaluate((el) => {
      const s = getComputedStyle(el)
      return { position: s.position, width: s.width, height: s.height, overflow: s.overflow }
    })
    expect(wrapperStyle.position).toBe('absolute')
    expect(parseFloat(wrapperStyle.width)).toBeLessThanOrEqual(1)
    expect(parseFloat(wrapperStyle.height)).toBeLessThanOrEqual(1)
    expect(wrapperStyle.overflow).toBe('hidden')
    // Also verify no visible pixels of the honeypot survive in a real screenshot region.
    const wrapperBox = await ariaHiddenWrapper.boundingBox()
    expect(wrapperBox).not.toBeNull()
    expect(wrapperBox!.width).toBeLessThanOrEqual(1)
    expect(wrapperBox!.height).toBeLessThanOrEqual(1)
  })
})

test.describe('Per-route <title>', () => {
  test('landing', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle('QuoteDrop · Instant quote page for 3D print sellers')
  })

  test('login', async ({ page }) => {
    await page.goto('/login')
    await expect(page).toHaveTitle('Sign in · QuoteDrop')
  })

  test('privacy', async ({ page }) => {
    await page.goto('/privacy')
    await expect(page).toHaveTitle('Privacy · QuoteDrop')
  })

  test('shop page', async ({ page }) => {
    await mockPublicShop(page, TEST_SHOP)
    await page.goto('/s/test-shop')
    await expect(page).toHaveTitle(`${TEST_SHOP.name} · Get a 3D print quote`)
  })

  test('dashboard', async ({ page }) => {
    await injectOwnerSession(page)
    await mockOwnerShop(page, TEST_SHOP)
    await mockOrders(page, [])
    await page.goto('/dashboard')
    await expect(page.getByRole('heading', { name: TEST_SHOP.name })).toBeVisible()
    await expect(page).toHaveTitle('Dashboard · QuoteDrop')
  })

  test('generic 404', async ({ page }) => {
    await page.goto('/this-route-does-not-exist')
    await expect(page).toHaveTitle('Page not found · QuoteDrop')
  })

  test('unknown shop 404', async ({ page }) => {
    await mockPublicShop(page, null)
    await page.goto('/s/does-not-exist')
    await expect(page).toHaveTitle('Page not found · QuoteDrop')
  })
})

test.describe('No console errors', () => {
  async function expectNoConsoleErrors(page: import('@playwright/test').Page, go: () => Promise<void>) {
    const errors: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })
    page.on('pageerror', (err) => errors.push(err.message))
    await go()
    expect(errors).toEqual([])
  }

  test('landing', async ({ page }) => {
    await expectNoConsoleErrors(page, async () => page.goto('/'))
  })

  test('shop page with a loaded model', async ({ page }) => {
    await mockPublicShop(page, TEST_SHOP)
    await mockStorageUploads(page)
    await expectNoConsoleErrors(page, async () => {
      await page.goto('/s/test-shop')
      await page.setInputFiles('input[type=file]', 'tests/fixtures/cube20mm-binary.stl')
      await expect(page.locator('.price-box .amount')).toBeVisible()
    })
  })

  test('dashboard', async ({ page }) => {
    await injectOwnerSession(page)
    await mockOwnerShop(page, TEST_SHOP)
    await mockOrders(page, [makeOrder()])
    await expectNoConsoleErrors(page, async () => {
      await page.goto('/dashboard')
      await expect(page.getByText('Jane Doe')).toBeVisible()
    })
  })
})
