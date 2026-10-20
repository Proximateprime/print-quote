/**
 * Cross-cutting "is this legit" checks: no dead links, real OG/Twitter tags, mobile 390px is
 * clean (no horizontal scroll, tap targets >= 40px), and no stray CSP violations. The CSP
 * listener is a no-op under the local mocked preview (which sends no CSP header at all — only
 * Netlify's deployed headers do), but is exercised for real by `npm run test:deployed`.
 */
import { expect, test, type Page } from '@playwright/test'
import { injectOwnerSession, mockOrders, mockOwnerShop, mockPublicShop, mockStorageUploads, TEST_SHOP } from './mocks'

async function watchForProblems(page: Page) {
  const consoleErrors: string[] = []
  const cspViolations: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text())
  })
  page.on('pageerror', (err) => consoleErrors.push(err.message))
  await page.addInitScript(() => {
    ;(window as unknown as { __csp: string[] }).__csp = []
    window.addEventListener('securitypolicyviolation', (e) => {
      ;(window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective}: ${e.blockedURI}`)
    })
  })
  return {
    consoleErrors,
    async cspViolationsNow() {
      return page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? [])
    },
  }
}

const SIMPLE_ROUTES = ['/', '/login', '/privacy']

test.describe('No console or CSP errors', () => {
  for (const route of SIMPLE_ROUTES) {
    test(`route ${route}`, async ({ page }) => {
      const watch = await watchForProblems(page)
      await page.goto(route)
      await page.waitForTimeout(300)
      expect(watch.consoleErrors).toEqual([])
      expect(await watch.cspViolationsNow()).toEqual([])
    })
  }

  test('/s/example', async ({ page }) => {
    const watch = await watchForProblems(page)
    await page.goto('/s/example')
    await page.setInputFiles('input[type=file]', 'tests/fixtures/cube20mm-binary.stl')
    await expect(page.locator('.price-box .amount')).toBeVisible()
    expect(watch.consoleErrors).toEqual([])
    expect(await watch.cspViolationsNow()).toEqual([])
  })

  test('/dashboard (authenticated)', async ({ page }) => {
    const watch = await watchForProblems(page)
    await injectOwnerSession(page)
    await mockOwnerShop(page, TEST_SHOP)
    await mockOrders(page, [])
    await page.goto('/dashboard')
    await expect(page.getByRole('heading', { name: TEST_SHOP.name })).toBeVisible()
    expect(watch.consoleErrors).toEqual([])
    expect(await watch.cspViolationsNow()).toEqual([])
  })
})

test.describe('Open Graph / Twitter card tags', () => {
  test('the homepage has real, absolute-URL social preview tags', async ({ page }) => {
    await page.goto('/')
    const get = (sel: string) => page.locator(sel).getAttribute('content')
    expect(await get('meta[property="og:title"]')).toBeTruthy()
    expect(await get('meta[property="og:description"]')).toBeTruthy()
    const ogImage = await get('meta[property="og:image"]')
    expect(ogImage).toMatch(/^https:\/\/.+\/og-image\.png$/)
    const ogUrl = await get('meta[property="og:url"]')
    expect(ogUrl).toMatch(/^https:\/\//)
    expect(await get('meta[name="twitter:card"]')).toBe('summary_large_image')
    expect(await get('meta[name="twitter:image"]')).toMatch(/^https:\/\//)
    expect(await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')).toBeTruthy()
  })
})

test.describe('No dead links', () => {
  async function collectHrefs(page: Page): Promise<string[]> {
    return page.$$eval('a[href]', (as) => as.map((a) => a.getAttribute('href') || ''))
  }

  async function checkLinks(page: Page, hrefs: string[]) {
    for (const href of hrefs) {
      if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) continue
      if (/^https?:\/\//.test(href)) {
        expect(href.startsWith('https://'), `external link must be https: ${href}`).toBe(true)
        expect(href, `external link must not point at localhost: ${href}`).not.toMatch(/localhost|127\.0\.0\.1/)
        continue
      }
      await page.goto(href)
      await expect(page.getByRole('heading', { name: /page not found/i }), `internal link should resolve: ${href}`).toHaveCount(0)
    }
  }

  test('landing page links all resolve', async ({ page }) => {
    await page.goto('/')
    const hrefs = await collectHrefs(page)
    expect(hrefs.length).toBeGreaterThan(0)
    await checkLinks(page, hrefs)
  })

  test('login page links all resolve', async ({ page }) => {
    await page.goto('/login')
    const hrefs = await collectHrefs(page)
    await checkLinks(page, hrefs)
  })

  test('privacy page links all resolve', async ({ page }) => {
    await page.goto('/privacy')
    const hrefs = await collectHrefs(page)
    await checkLinks(page, hrefs)
  })

  test('example shop links all resolve', async ({ page }) => {
    await page.goto('/s/example')
    const hrefs = await collectHrefs(page)
    await checkLinks(page, hrefs)
  })

  test('404 page link resolves', async ({ page }) => {
    await page.goto('/this-route-does-not-exist')
    const hrefs = await collectHrefs(page)
    await checkLinks(page, hrefs)
  })

  test('dashboard links all resolve', async ({ page }) => {
    await injectOwnerSession(page)
    await mockOwnerShop(page, TEST_SHOP)
    await mockOrders(page, [])
    await page.goto('/dashboard')
    await expect(page.getByRole('heading', { name: TEST_SHOP.name })).toBeVisible()
    const hrefs = await collectHrefs(page)
    await checkLinks(page, hrefs)
  })
})

test.describe('Mobile 390px is clean', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  async function expectNoHorizontalOverflow(page: Page) {
    const { scrollWidth, innerWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }))
    expect(scrollWidth).toBeLessThanOrEqual(innerWidth + 1)
  }

  async function expectTapTargetsAreBigEnough(page: Page) {
    const sizes = await page.$$eval('.btn, .chip', (els) =>
      els
        .filter((el) => {
          const r = el.getBoundingClientRect()
          const style = getComputedStyle(el)
          return r.width > 0 && r.height > 0 && style.visibility !== 'hidden' && style.display !== 'none'
        })
        .map((el) => {
          const r = el.getBoundingClientRect()
          return { height: Math.round(r.height), text: (el.textContent || '').trim().slice(0, 30) }
        }),
    )
    for (const s of sizes) {
      expect(s.height, `tap target too small: "${s.text}" (${s.height}px)`).toBeGreaterThanOrEqual(39)
    }
  }

  test('/ has no overflow and big-enough tap targets', async ({ page }) => {
    await page.goto('/')
    await expectNoHorizontalOverflow(page)
    await expectTapTargetsAreBigEnough(page)
  })

  test('/login has no overflow and big-enough tap targets', async ({ page }) => {
    await page.goto('/login')
    await expectNoHorizontalOverflow(page)
    await expectTapTargetsAreBigEnough(page)
  })

  test('/s/example has no overflow', async ({ page }) => {
    await page.goto('/s/example')
    await expectNoHorizontalOverflow(page)
    await page.setInputFiles('input[type=file]', 'tests/fixtures/cube20mm-binary.stl')
    await expect(page.locator('.price-box .amount')).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await expectTapTargetsAreBigEnough(page)
  })

  test('/s/test-shop has no overflow', async ({ page }) => {
    await mockPublicShop(page, TEST_SHOP)
    await mockStorageUploads(page)
    await page.goto('/s/test-shop')
    await expectNoHorizontalOverflow(page)
    await page.setInputFiles('input[type=file]', 'tests/fixtures/cube20mm-binary.stl')
    await expect(page.locator('.price-box .amount')).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })

  test('/dashboard has no overflow', async ({ page }) => {
    await injectOwnerSession(page)
    await mockOwnerShop(page, TEST_SHOP)
    await mockOrders(page, [])
    await page.goto('/dashboard')
    await expect(page.getByRole('heading', { name: TEST_SHOP.name })).toBeVisible()
    await expectNoHorizontalOverflow(page)
  })

  test('/privacy has no overflow', async ({ page }) => {
    await page.goto('/privacy')
    await expectNoHorizontalOverflow(page)
  })
})

test.describe('Voice: first person singular, no "we/our"', () => {
  const PATTERN = /\bwe\b|\bwe'll\b|\bour\b|our team/i

  async function expectNoWeOurText(page: Page) {
    const text = await page.locator('body').innerText()
    const match = text.match(PATTERN)
    expect(match, `found "we/our" language: ${match?.[0]}`).toBeNull()
  }

  test('landing', async ({ page }) => {
    await page.goto('/')
    await expectNoWeOurText(page)
  })

  test('login (both tabs)', async ({ page }) => {
    await page.goto('/login')
    await expectNoWeOurText(page)
    await page.getByRole('tab', { name: /email & password/i }).click()
    await expectNoWeOurText(page)
  })

  test('privacy', async ({ page }) => {
    await page.goto('/privacy')
    await expectNoWeOurText(page)
  })

  test('example shop', async ({ page }) => {
    await page.goto('/s/example')
    await page.setInputFiles('input[type=file]', 'tests/fixtures/cube20mm-binary.stl')
    await expect(page.locator('.price-box .amount')).toBeVisible()
    await page.locator('details', { hasText: 'How is this estimated?' }).locator('summary').click()
    await expectNoWeOurText(page)
  })

  test('dashboard', async ({ page }) => {
    await injectOwnerSession(page)
    await mockOwnerShop(page, TEST_SHOP)
    await mockOrders(page, [])
    await page.goto('/dashboard')
    await expect(page.getByRole('heading', { name: TEST_SHOP.name })).toBeVisible()
    await expectNoWeOurText(page)
  })
})
