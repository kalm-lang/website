import { escape } from './code.mjs';
import { manifest, siteUrl, version } from './site.mjs';

import { readDocument } from './content.mjs';

function markdownIndex(pages) {
  return [...manifest(pages.filter(page => page.raw))].map(([group, entries]) =>
    `## ${group}\n\n` + entries.map(page =>
      `- [${page.title}](${siteUrl(page.raw)}): ${page.description}`).join('\n')).join('\n\n');
}

export function writeDiscovery(pages, write) {
  const index = markdownIndex(pages);
  const introduction = `> Documentation for Kalm ${version}, a programming language for the JVM.`;
  if (pages.some(page => page.path === '/docs/ai-agents/')) writeAgentGuide(pages, introduction, index, write);
  write('/robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl('/sitemap.xml')}\n`);
  write('/sitemap.xml', [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...pages.map(page => `  <url><loc>${escape(siteUrl(page.path))}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n'));
}

function writeAgentGuide(pages, introduction, index, write) {
  const workflow = readDocument('content/agent/workflow.md').content.trim();
  write('/agent.md', `# Kalm agent guide\n\n${introduction}\n\n${workflow}\n\n${index}\n`);

  const references = [
    ...pages.filter(page => page.specification && page.version === version && page.status === 'final'),
    ...['/docs/status/', '/docs/limitations/', '/docs/cli/', '/docs/language/', '/docs/java/']
      .map(path => pages.find(page => page.path === path)).filter(Boolean),
  ];
  write('/skills/kalm/SKILL.md', [
    '---',
    'name: kalm',
    'description: Write, review, or troubleshoot Kalm and Kalm Script on the JVM. Use for .kalm or .kalms files, Kalm tooling, language semantics, and Java interoperability.',
    `metadata:\n  documentation-version: "${version}"`,
    '---',
    '',
    '# Kalm',
    '',
    workflow,
    '',
    '## Find the right reference',
    '',
    `These references cover Kalm ${version}. For another edition or another topic, consult the [Markdown sitemap](${siteUrl('/agent.md')}).`,
    '',
    ...references.map(page => `- [${page.title}](${siteUrl(page.raw)})`),
    '',
  ].join('\n'));

}

export function notFound() {
  return `<main id="main" tabindex="-1" class="missing-page">
    <div class="missing-mark" aria-hidden="true"><span>4</span><span>0</span><span>4</span></div>
    <h1>Page not found</h1>
    <p>The address may have changed. Search for the page or head home.</p>
    <div class="actions"><a class="button primary" href="/">Home</a><a class="button" href="/search/">Search</a></div>
  </main>`;
}
