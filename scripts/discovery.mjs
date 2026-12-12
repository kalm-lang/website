import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import MarkdownIt from 'markdown-it';
import { escape } from './code.mjs';
import { manifest, siteUrl, sourceMarkdown, version } from './site.mjs';

const workflow = readFileSync(new URL('../content/agent-workflow.md', import.meta.url), 'utf8').trim();

function markdownIndex(pages) {
  return [...manifest(pages.filter(page => page.raw))].map(([group, entries]) =>
    `## ${group}\n\n` + entries.map(page =>
      `- [${page.title}](${siteUrl(page.raw)}): ${page.description}`).join('\n')).join('\n\n');
}

export function writeDiscovery(pages, write) {
  const index = markdownIndex(pages);
  const introduction = `> Documentation for Kalm ${version}, a programming language for the JVM.`;
  const md = new MarkdownIt();
  const documents = pages.filter(page => page.raw).map(page => {
    const body = sourceMarkdown(page);
    const tokens = md.parse(page.content, {});
    return {
      title: page.title,
      description: page.description,
      url: siteUrl(page.path),
      markdown: siteUrl(page.raw),
      ...(page.specification && { version: page.version, status: page.status }),
      headings: tokens.flatMap((token, i) =>
        token.type === 'heading_open' && token.tag !== 'h1' ? [tokens[i + 1].content] : []),
      sha256: createHash('sha256').update(body).digest('hex'),
    };
  });
  write('/agent-index.json', JSON.stringify({ schemaVersion: 1, documentationVersion: version, documents }, null, 2) + '\n');
  write('/llms.txt', `# Kalm\n\n${introduction}\n\n${index}\n`);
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
    `These references cover Kalm ${version}. For another edition or another topic, consult the [Markdown sitemap](${siteUrl('/llms.txt')}).`,
    `For programmatic retrieval, filter the [agent index](${siteUrl('/agent-index.json')}) by title, heading, or specification edition, then fetch only the matching Markdown. Use its SHA-256 hashes to invalidate cached copies.`,
    '',
    ...references.map(page => `- [${page.title}](${siteUrl(page.raw)})`),
    '',
  ].join('\n'));
  write('/robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl('/sitemap.xml')}\n`);
  write('/sitemap.xml', [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...pages.map(page => `  <url><loc>${escape(siteUrl(page.path))}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n'));
}

export function sitemap(pages) {
  const sections = [...manifest(pages)].map(([group, entries]) =>
    `<section><h2>${escape(group)}</h2><ul>${entries.map(page =>
      `<li><a href="${escape(page.path)}">${escape(page.title)}</a>${page.raw
        ? ` <a class="sitemap-source" href="${escape(page.raw)}" aria-label="${escape(page.title)} as Markdown">Markdown</a>` : ''}</li>`
    ).join('')}</ul></section>`).join('');
  return `<main id="main" tabindex="0" class="sitemap-page"><header class="article-header"><h1>Site map</h1></header>
    <div class="prose"><p>Browse the Kalm website or open a page as Markdown.</p>
      <p><a href="/sitemap.xml">XML sitemap</a> · <a href="/llms.txt">Markdown index</a></p>
      <nav class="sitemap-sections" aria-label="Site map">${sections}</nav>
    </div></main>`;
}
