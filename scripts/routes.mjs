import { discoverSection, specifications } from './content.mjs';
import { readFileSync } from 'node:fs';

const agentSetup = {
  path: '/docs/ai-agents/',
  source: 'content/agent-setup.md',
  title: 'AI agent setup',
  description: 'Set up a coding agent for Kalm with a portable skill, version-aware references, and a standalone Markdown guide.',
  section: 'docs',
  group: 'AI tools',
  order: 0,
  content: readFileSync(new URL('../content/agent-setup.md', import.meta.url), 'utf8'),
};

export const routes = [
  ...discoverSection('docs'), agentSetup, ...specifications(),
  ...discoverSection('examples'), ...discoverSection('learn'),
];
const seen = new Set();
for (const route of routes) {
  if (seen.has(route.path)) throw new Error(`Duplicate route: ${route.path}`);
  seen.add(route.path);
}
export const sectionLinks = [
  { section: 'docs', path: '/docs/quick-start/', title: 'docs', icon: 'book-open' },
  { section: 'examples', path: '/examples/', title: 'examples', icon: 'code-xml' },
  { section: 'learn', path: '/learn/', title: 'learn', icon: 'route' },
];
export const learningPath = routes.find(route => route.path === '/learn/path/')?.path ?? '/learn/';
