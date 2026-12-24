import { defineConfig } from '@playwright/test'

const PORT = process.env.LAUNCH_PORT ?? '3102'
const baseURL = `http://localhost:${PORT}`

/**
 * The start rehearsal: the real sign-in on an empty, migrated database.
 * Needs DATABASE_URL, SESSION_SECRET and BETTER_AUTH_SECRET.
 */
export default defineConfig({
  testDir: './tests/launch',
  forbidOnly: !!process.env.CI,
  retries: 0, // A second try would find a database that is no longer empty.
  workers: 1,
  reporter: 'list',
  timeout: 420_000,
  expect: { timeout: 120_000 },
  use: {
    baseURL,
    trace: 'retain-on-failure',
    navigationTimeout: 90_000,
    actionTimeout: 120_000,
    launchOptions: process.env.CHROME ? { executablePath: process.env.CHROME } : {},
  },
  webServer: {
    command: `pnpm run dev --port ${PORT}`,
    url: `${baseURL}/login`,
    reuseExistingServer: true,
    timeout: 180_000,
  },
})
