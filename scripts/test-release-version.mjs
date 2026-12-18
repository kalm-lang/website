import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const resolver = fileURLToPath(new URL('./resolve-release-version.mjs', import.meta.url));
function resolve(env) {
  return spawnSync(process.execPath, [resolver], {
    encoding: 'utf8',
    env: {...process.env, GITHUB_ACTIONS: '', EVENT_NAME: '', INPUT_VERSION: '', INPUT_STATUS: '', WEBSITE_TAG: '', ...env},
  });
}
function output(result) {
  assert.equal(result.status, 0, result.stderr);
  return Object.fromEntries(result.stdout.trim().split('\n').map(line => line.trim().split('=')));
}

test('manual and tag releases resolve numbered patches as final releases', () => {
  for (const suffix of ['', '-1', '-2', '-999', '-1000', '-12345678901234567890']) {
    const version = `1.2.0${suffix}`;
    const manual = output(resolve({EVENT_NAME: 'workflow_dispatch', INPUT_VERSION: version, INPUT_STATUS: 'final'}));
    const tagged = output(resolve({EVENT_NAME: 'push', WEBSITE_TAG: `v${version}`}));
    assert.deepEqual(manual, tagged);
    assert.equal(manual.version, '1.2.0');
    assert.equal(manual.release_version, version);
    assert.equal(manual.prerelease, 'false');
  }
});

test('an empty manual selection uses the configured Kalm version', () => {
  const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const selected = output(resolve({EVENT_NAME: 'workflow_dispatch'}));
  assert.equal(selected.release_version, manifest.kalmVersion.split(/[+-]/, 1)[0]);
});

test('status suffixes remain prereleases and can follow a website patch', () => {
  for (const version of ['1.2.0', '1.2.0-2']) {
    const manual = output(resolve({EVENT_NAME: 'workflow_dispatch', INPUT_VERSION: version, INPUT_STATUS: 'rc-1'}));
    const tagged = output(resolve({EVENT_NAME: 'push', WEBSITE_TAG: `v${version}-rc-1`}));
    assert.deepEqual(manual, tagged);
    assert.equal(manual.prerelease, 'true');
  }
});

test('rejects invalid patch numbers and explicit final tag suffixes', () => {
  for (const suffix of ['-0', '-01', '-1-final']) {
    assert.notEqual(resolve({EVENT_NAME: 'push', WEBSITE_TAG: `v1.2.0${suffix}`}).status, 0, suffix);
  }
  for (const version of ['1.2.0-0', '1.2.0-01']) {
    assert.notEqual(resolve({EVENT_NAME: 'workflow_dispatch', INPUT_VERSION: version}).status, 0, version);
  }
});
