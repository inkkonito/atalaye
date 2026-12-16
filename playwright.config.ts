import { defineConfig, devices } from '@playwright/test'

/** PW_CHANNEL=chrome uses the installed Chrome instead of Playwright's own browser. */
const channel = process.env['PW_CHANNEL']
export default defineConfig({
  testDir: 'web/tests',
  use: { baseURL: 'http://localhost:4173', timezoneId: 'America/New_York', ...(channel && { channel }) },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'], ...(channel && { channel }) } },
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: { command: 'npm run build && npm run preview', url: 'http://localhost:4173', reuseExistingServer: false },
})
