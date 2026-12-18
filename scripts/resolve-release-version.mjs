import { readFile } from 'node:fs/promises';

function fail(message) {
  if (process.env.GITHUB_ACTIONS === 'true') {
    const annotation = message.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
    console.error(`::error title=Website release selection failed::${annotation}`);
  }
  throw new Error(message);
}

const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const versionPattern = /^((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))(?:-([1-9]\d*))?$/;
const statusPattern = /^[a-z][a-z0-9-]*$/;
const eventName = process.env.EVENT_NAME;
const tagName = process.env.WEBSITE_TAG ?? '';
let version;
let status;
let patch;

if (eventName === 'push') {
  const match = /^v((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))(?:-([1-9]\d*))?(?:-([a-z][a-z0-9-]*))?$/.exec(tagName);
  if (!match) fail(`Tag ${tagName || '(empty)'} must use vX.Y.Z with an optional positive patch number and -status suffix`);
  version = match[1];
  patch = match[2] ?? '';
  status = match[3] ?? 'final';
  if (match[3] === 'final') fail('Final releases omit the -final tag suffix');
} else {
  const defaultVersion = String(packageJson.kalmVersion ?? '').split(/[+-]/, 1)[0];
  const selected = process.env.INPUT_VERSION?.trim() || defaultVersion;
  const match = versionPattern.exec(selected);
  if (!match) fail(`Website release version must use X.Y.Z with an optional positive patch number; received: ${selected || '(empty)'}`);
  version = match[1];
  patch = match[2] ?? '';
  status = (process.env.INPUT_STATUS?.trim() ?? '').replace(/^-/, '') || 'final';
  if (!statusPattern.test(status)) fail(`Invalid release status: ${status}`);
  if (status === 'final' && process.env.INPUT_STATUS?.trim().startsWith('-')) {
    fail('Final releases omit the -final status suffix');
  }
}

const releaseVersion = `${version}${patch ? `-${patch}` : ''}${status === 'final' ? '' : `-${status}`}`;
const tag = `v${releaseVersion}`;
if (eventName === 'push' && tagName !== tag) fail(`Tag ${tagName} does not match resolved website version ${tag}`);

console.log(`version=${version}`);
console.log(`patch=${patch}`);
console.log(`status=${status}`);
console.log(`release_version=${releaseVersion}`);
console.log(`prerelease=${status === 'final' ? 'false' : 'true'}`);
console.log(`tag=${tag}`);
