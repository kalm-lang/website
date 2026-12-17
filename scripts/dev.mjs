import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';

if (!process.env.KALM_DOCUMENTATION_DIR) {
  const siblingDocumentation = resolve(import.meta.dirname, '../../documentation');
  if (existsSync(resolve(siblingDocumentation, 'generated/index.mjs'))) {
    process.env.KALM_DOCUMENTATION_DIR = siblingDocumentation;
  }
}

await import('./generate.mjs');

const vite = resolve(import.meta.dirname, '../node_modules/vite/bin/vite.js');
const server = spawn(process.execPath, [vite, ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: process.env,
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.kill(signal));
}
server.once('exit', (code, signal) => {
  process.exit(code ?? (signal ? 1 : 0));
});
