import { defineConfig } from '@playwright/test';

// E2E runs the real built client, not the dev server, so Vite's on-demand compilation and
// dependency re-optimisation cannot reload the page mid-scenario.
const BASE = 'http://127.0.0.1:4000';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  // Scenarios share nothing (each has its own page and its own local game), so they run side by
  // side; the steps inside one still run in order. Four is the quickest here: eight was slower,
  // the software renderer taking a core or more for each. CI's machines are small and keep to one.
  // See docs/open-questions.md G-24.
  workers: process.env.CI ? 1 : 4,
  forbidOnly: true,
  retries: 0,
  reporter: [['html', { open: 'never' }]],
  timeout: 120_000,
  expect: {
    timeout: 30_000,
    toHaveScreenshot: {
      maxDiffPixels: 0,
      // Playwright's default per-pixel colour threshold (0.2) calls two dark colours equal: it did
      // not see the zombie hole appear on the dark field (that difference needs 0.15 or less).
      // Zero is too strict: where translucent shapes overlap, antialiasing differs by a few grey
      // levels from run to run on one machine (up to 0.06). See docs/open-questions.md G-8.
      threshold: 0.1,
      animations: 'disabled',
      caret: 'hide',
      scale: 'css'
    }
  },
  use: {
    baseURL: BASE,
    trace: 'retain-on-failure',
    serviceWorkers: 'block',
    deviceScaleFactor: 1,
    timezoneId: 'UTC',
    locale: 'en-US',
    launchOptions: {
      args: [
        '--font-render-hinting=none',
        '--disable-font-subpixel-positioning',
        '--disable-lcd-text',
        '--force-device-scale-factor=1',
        '--disable-gpu',
        '--use-gl=swiftshader'
      ]
    }
  },
  snapshotPathTemplate: '{testDir}/{testFileDir}/screenshots/{arg}{ext}',
  projects: [
    { name: 'table', use: { browserName: 'chromium', viewport: { width: 1920, height: 1080 } } },
    {
      name: 'table-4k',
      testMatch: '**/*responsive*/*.spec.ts',
      use: { browserName: 'chromium', viewport: { width: 3840, height: 2160 } }
    }
  ],
  webServer: [
    {
      // `bun run test:e2e` builds first (see package.json build:e2e, which sets the VITE_* env);
      // Playwright only serves the finished build.
      command: 'bun run preview',
      url: BASE,
      timeout: 120_000,
      reuseExistingServer: false
    }
  ]
});
