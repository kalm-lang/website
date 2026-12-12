import { defineConfig } from '@playwright/test';

const port = Number(process.env.KALM_TEST_BROWSER_PORT ?? 43717);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './tests',
  use: {
    baseURL,
    channel: process.env.KALM_TEST_BROWSER_CHANNEL || undefined,
    reducedMotion: 'reduce',
  },
  webServer: {
    command: `npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
  },
});
