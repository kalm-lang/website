import { pathToFileURL } from 'node:url';
import { expandMarkdownVariables } from './site.mjs';
import * as specification from '@kalm-lang/specification';
import {resolve} from 'node:path';
import {contentCapabilities} from './capabilities.mjs';

const checkout = process.env.KALM_DOCUMENTATION_DIR;
const documentation = await import(checkout
  ? pathToFileURL(resolve(checkout, 'generated/index.mjs')).href
  : '@kalm-lang/documentation');
const { documents, assets = {} } = documentation;
const { versions = {}, drafts = {}, changes = {} } = specification;
export const capabilities = contentCapabilities(documents);

// Logical package paths are stable across installations and support authored relative links.
export const repository = resolve(import.meta.dirname, '..');
export const contentRoot = 'content';
export function readDocument(file) {
  const key = file.replaceAll('\\', '/');
  const record = documents[key];
  if (!record) throw new Error(`Missing packaged documentation: ${key}`);
  const metadata = { ...record.metadata };
  let content = record.content;
  let rawMarkdown = record.markdown;
  // The published documentation contains quizzes, which are deferred from this website release.
  if (key === 'content/learn/index.md') {
    metadata.learnCards = metadata.learnCards?.filter(path => !path.startsWith('/learn/quizzes/'));
    content = content.replace('Build a small project one step at a time, or see what you remember with a quick quiz.', 'Build a small project one step at a time.');
    rawMarkdown = `---\n${JSON.stringify(metadata, null, 2)}\n---\n${content}`;
  }
  if (key === 'content/learn/complete.md') {
    const omitQuiz = text => text.replaceAll(' or [try a quiz](/learn/quizzes/)', '');
    content = omitQuiz(content);
    rawMarkdown = omitQuiz(rawMarkdown);
  }
  return { ...metadata, content: expandMarkdownVariables(content), source: record.file,
    rawMarkdown: expandMarkdownVariables(rawMarkdown) };
}
export function contentFiles(section) {
  return Object.keys(documents).filter(file => file.startsWith(`content/${section}/`) && file.endsWith('.md')
    && !file.startsWith('content/learn/quizzes/'));
}
export function homeDocument() {
  const key = ['content/home/index.md', 'content/index.md'].find(file => Object.hasOwn(documents, file));
  return key ? readDocument(key) : undefined;
}
export function catalog() { return assets['content/examples/topics.json']; }
export function discoverSection(section) {
  return contentFiles(section).map(file => {
    const document = readDocument(file);
    const slug = file.slice(`content/${section}/`.length).replace(/\.md$/, '').replace(/\/index$/, '');
    return { ...document, path: `/${section}/${slug === 'index' ? '' : `${slug}/`}`, section,
      group: document.group ?? (section === 'docs' ? 'Handbook' : section) };
  }).sort((a, b) => a.order - b.order || a.path.localeCompare(b.path));
}
export const specificationAliases = [];
export function specifications() {
  specificationAliases.length = 0;
  const finalVersions = new Set(Object.values(versions).map(record => record.metadata.version));
  const all = [...Object.values(versions), ...Object.values(drafts)];
  const routes = all.map(record => {
    const { version, status } = record.metadata;
    const final = status === 'final';
    const path = `/docs/specifications/${version}${final ? '' : '-' + status}/`;
    const short = version.replace(/\.0$/, '');
    if (final || !finalVersions.has(version)) specificationAliases.push([`/docs/specifications/${short}/`, path]);
    return { title: `${version}${final ? '' : ' ' + status}`, version, status, order: 0, path,
      source: `specification/${record.file}`, rawMarkdown: expandMarkdownVariables(record.markdown),
      content: expandMarkdownVariables(record.markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').replace(/^\s*# [^\n]+\r?\n/, '')),
      section: 'docs', group: 'Specifications', specification: true };
  });
  for (const record of Object.values(changes)) {
    const { version, status } = record.metadata;
    const identity = version + (status === 'final' ? '' : `-${status}`);
    routes.push({ title: `${identity} changes`, version, status, order: 0,
      path: `/docs/specifications/${identity}/changes/`, source: `specification/${record.file}`,
      rawMarkdown: expandMarkdownVariables(record.markdown),
      content: expandMarkdownVariables(record.markdown.replace(/^\s*# [^\n]+\r?\n/, '')),
      section: 'docs', group: 'Specifications', specification: true });
  }
  return routes.sort((a, b) =>
    b.version.localeCompare(a.version, undefined, { numeric: true }) ||
    Number(b.status === 'final') - Number(a.status === 'final') ||
    a.status.localeCompare(b.status) || a.path.localeCompare(b.path));
}
