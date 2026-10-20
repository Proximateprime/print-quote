import { defineConfig, devices } from '@playwright/test'

const PORT = 4173
const baseURL = process.env.BASE_URL || `http://localhost:${PORT}`

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  timeout: 30_000,
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'mobile', use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
  // When BASE_URL is supplied (e.g. for live tests against a running preview or deployed site),
  // we assume a server is already up and skip managing one ourselves.
  webServer: process.env.BASE_URL
    ? undefined
    : {
        // Build with deterministic fake Supabase env vars so these mocked tests never depend on
        // (or accidentally hit) a real backend, regardless of what's in the ambient environment.
        command: `VITE_SUPABASE_URL=https://fake-project.supabase.co VITE_SUPABASE_ANON_KEY=fake-anon-key npm run build && npx vite preview --port ${PORT} --strictPort`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
})
