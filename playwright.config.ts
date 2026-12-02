import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';

const root = __dirname;
const e2eDatabaseUrl = `file:${path.join(root, 'server', 'prisma', 'e2e.db').replace(/\\/g, '/')}`;

export default defineConfig({
  testDir: './e2e/tests',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  outputDir: './test-results',
  use: {
    baseURL: 'http://127.0.0.1:5173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    viewport: { width: 1440, height: 1000 },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'node server/dist/src/index.js',
      cwd: root,
      url: 'http://127.0.0.1:5000/api/auth/me',
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        DATABASE_URL: e2eDatabaseUrl,
        JWT_SECRET: 'e2e-test-secret',
        PORT: '5000',
        CORS_ORIGIN: 'http://127.0.0.1:5173,http://localhost:5173',
      },
    },
    {
      command: 'npm --prefix client run preview -- --host 127.0.0.1 --port 5173',
      cwd: root,
      url: 'http://127.0.0.1:5173',
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
