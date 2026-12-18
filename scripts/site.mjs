import { existsSync, readFileSync } from 'node:fs';
import MarkdownIt from 'markdown-it';
import { resolve } from 'node:path';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const envFile = resolve(import.meta.dirname, '../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);
const origin = new URL(process.env.KALM_BASE_URL || process.env.KALM_SITE_ORIGIN || pkg.homepage);
if (!['http:', 'https:'].includes(origin.protocol) || origin.href !== origin.origin + '/') {
  throw new Error('KALM_BASE_URL must be an HTTP(S) origin without a path');
}
export const version = pkg.kalmVersion;
export const siteVersion = process.env.KALM_SITE_VERSION || version;
export const siteUrl = path => new URL(path, origin).href;
const configuredUrl = (name, fallback) => {
  const url = new URL(process.env[name] || fallback);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error(`${name} must be an HTTP(S) URL`);
  return url.href;
};
const markdownVariables = {
  'base-url': origin.origin,
  'site-version': siteVersion,
  'skill-url': configuredUrl('KALM_SKILL_URL', siteUrl('/skills/kalm/SKILL.md')),
  'agent-url': configuredUrl('KALM_AGENT_URL', siteUrl('/agent.md')),
  'docs-url': configuredUrl('KALM_DOCS_URL', siteUrl('/docs/')),
  'examples-url': configuredUrl('KALM_EXAMPLES_URL', siteUrl('/examples/')),
  'learn-url': configuredUrl('KALM_LEARN_URL', siteUrl('/learn/')),
};
export const expandMarkdownVariables = text => text.replace(/\{\{([\w-]+)\}\}/g,
  (placeholder, name) => markdownVariables[name] ?? placeholder);
export const markdownPath = path => path === '/' ? '/index.md' : path.replace(/\/$/, '') + '.md';
export const titleFor = title => title === 'Kalm' ? 'Kalm | A language for the JVM' : `${title} | Kalm`;
export const homeDescription = 'Kalm is a JVM language with access to Java libraries. Learn the syntax, browse examples, and build your first project.';

const md = new MarkdownIt();
export function pageDescription(route) {
  if (route.description) return route.description;
  if (route.specification) {
    return `Kalm ${route.title} ${route.path.endsWith('/changes/') ? 'and migration notes.' : 'language specification.'}`;
  }
  const tokens = md.parse(route.content, {});
  const paragraph = tokens.find((token, index) => token.type === 'inline' && tokens[index - 1]?.type === 'paragraph_open');
  const prose = paragraph?.children?.map(token => token.type === 'softbreak' ? ' ' : token.content).join('').trim();
  if (!prose) return `${route.title} in the Kalm ${route.section === 'docs' ? 'documentation' : route.section === 'learn' ? 'learning guide' : 'examples'}.`;
  return prose.length > 155 ? prose.slice(0, 155).replace(/\s+\S*$/, '') + '…' : prose;
}

export function sourceMarkdown(route) {
  if (route.rawMarkdown !== undefined) return expandMarkdownVariables(route.rawMarkdown);
  const body = route.content.trimStart();
  return expandMarkdownVariables((body.startsWith('# ') ? body : `# ${route.title}\n\n${body}`).trimEnd() + '\n');
}

export function manifest(pages) {
  const groups = new Map();
  for (const page of pages) {
    const group = page.section === 'docs' ? page.group : { examples: 'Examples', learn: 'Learn' }[page.section] ?? 'Site';
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(page);
  }
  return groups;
}
