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

export function sitemap(pages) {
  const groups = new Map();
  for (const page of pages.filter(page => page.path !== '/sitemap/')) {
    const section = { docs: 'Documentation', learn: 'Learn', examples: 'Examples' }[page.section] ?? 'Site';
    if (!groups.has(section)) groups.set(section, []);
    groups.get(section).push(page);
  }
  const renderTree = (entries, parent) => {
    const children = entries.filter(entry => entry.parent === parent);
    if (!children.length) return '';
    return `<ul>${children.map(({ page }) => `<li><div class="sitemap-row">
      <a href="${escape(page.path)}">${escape(page.title)}</a>${page.raw
        ? `<a class="sitemap-source" href="${escape(page.raw)}" aria-label="${escape(page.title)} as Markdown">.md</a>` : ''}</div>
      ${renderTree(entries, page.path)}</li>`).join('')}</ul>`;
  };
  const sections = [...groups].map(([section, items]) => {
    const entries = items.map(page => {
      const parent = items.find(candidate => candidate.title === page.navSection)
        ?? (page.lesson && items.find(candidate => candidate.path === '/learn/path/'))
        ?? items.filter(candidate => candidate !== page && page.path.startsWith(candidate.path))
          .sort((a, b) => b.path.length - a.path.length)[0];
      return { page, parent: parent?.path };
    });
    if (section === 'Site') return '';
    const subsets = Map.groupBy(entries.filter(entry => !entry.parent), ({ page }) =>
      section === 'Documentation' ? page.group : section);
    return `<section id="map-${section.toLowerCase()}"><h2>${section}</h2>${[...subsets].map(([group, roots], index) => {
      const rootPaths = new Set(roots.map(({ page }) => page.path));
      const branch = entries.filter(entry => entry.parent || rootPaths.has(entry.page.path));
      return `<details${section !== 'Examples' && index === 0 ? ' open' : ''}><summary>${escape(group === section ? 'Browse pages' : group)}</summary>
        ${renderTree(branch)}</details>`;
    }).join('')}</section>`;
  }).join('');
  return `<main id="main" tabindex="0" class="sitemap-page"><header class="article-header"><h1>Site map</h1></header>
    <div class="sitemap-body"><p>Browse Kalm’s documentation, lessons, and examples.</p>
      <nav class="sitemap-jumps" aria-label="Jump to a section">
        <a href="#map-documentation">Documentation</a><a href="#map-learn">Learn</a><a href="#map-examples">Examples</a>
      </nav>
      <nav class="sitemap-sections" aria-label="Site map">${sections}</nav>
      <p class="sitemap-utilities"><a href="/">Kalm home</a> <a href="/sitemap.xml">XML sitemap</a></p>
    </div></main>`;
}

export function notFound() {
  return `<main id="main" tabindex="0" class="missing-page">
    <div class="missing-mark" aria-hidden="true"><span>4</span><span>0</span><span>4</span></div>
    <h1>Page not found</h1>
    <p>The address may have changed. Find the page in the site map or head back home.</p>
    <div class="actions"><a class="button primary" href="/">Back home</a><a class="button" href="/sitemap/">Browse the site map</a></div>
  </main>`;
}
