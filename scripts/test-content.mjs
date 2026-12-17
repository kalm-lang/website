import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawn, spawnSync } from 'cross-spawn';
import { latestVersion } from '@kalm-lang/specification';
import { version as documentationVersion } from '@kalm-lang/documentation';
import { routes } from './routes.mjs';
import { validateCatalog, validateContent } from './validate-content.mjs';
import { redirects } from './redirects.mjs';

validateContent(routes);
validateCatalog(routes);
const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
assert.equal(typeof spawn, 'function');
assert.equal(typeof spawnSync, 'function');
assert.equal(latestVersion, manifest.kalmVersion, 'website must use the matching final specification');
assert.equal(documentationVersion, manifest.kalmVersion, 'website must use matching documentation');
assert.ok(routes.some(route => route.specification && route.status === 'final' && route.version === latestVersion));
assert.ok(routes.some(route => route.path === '/examples/match/'));
assert.ok(!routes.some(route => route.path.startsWith('/learn/quizzes/')), 'quizzes are deferred from this release');
assert.ok(routes.some(route => route.path === '/learn/path/'), 'the learning path remains available');
assert.ok(redirects().some(([from, to]) => from === '/examples/choose/' && to === '/examples/match/'));
console.log(`Validated ${routes.length} content routes for Kalm ${latestVersion}`);

assert(routes.some(route => route.path === `/docs/specifications/${latestVersion}/changes/`));
