import { defineConfig } from '@playwright/test';
import { createServer } from 'node:net';

async function availablePort() {
  return new Promise((resolve, reject) => {
    const server = createServer().once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(error => error ? reject(error) : resolve(String(port)));
    });
  });
}

// The test workers load this config again and must use the runner's preview port.
const port = Number(process.env.KALM_TEST_BROWSER_PORT ??= await availablePort());
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './tests',
  use: {
    baseURL,
    channel: process.env.KALM_TEST_BROWSER_CHANNEL || undefined,
    reducedMotion: 'reduce',
  },
  webServer: {
    command: `node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
  },
});
