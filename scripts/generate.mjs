import { cpSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { routes } from './routes.mjs';
import { markdown } from './render.mjs';
import { layout, article } from './layout.mjs';
import { home } from './home.mjs';
import { redirects, redirectPage } from './redirects.mjs';
import { validateContent, validateCatalog } from './validate-content.mjs';
import { renderLearn } from './learn.mjs';
import { homeDocument } from './content.mjs';
import { homeDescription, markdownPath, pageDescription, sourceMarkdown } from './site.mjs';
import { notFound, writeDiscovery } from './discovery.mjs';
import { searchEntry, searchPage } from './search.mjs';

validateContent(routes);
validateCatalog(routes);
rmSync('.generated', { recursive: true, force: true });
cpSync('public', '.generated/public', { recursive: true,
  filter: path => resolve(path) !== resolve('public/source') });
function write(target, data) {
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, data);
}
const output = (path, html) => write(resolve('.generated', `.${path}`, 'index.html'), html);
const asset = (path, data) => write(resolve('.generated/public', `.${path}`), data);
const homeSource = homeDocument();
const homePage = { ...homeSource, path: '/', title: 'Kalm', description: homeDescription, raw: homeSource && markdownPath('/') };
const articles = routes.map(route => ({ ...route, description: pageDescription(route), raw: markdownPath(route.path) }));
const search = { path: '/search/', title: 'Search Kalm', noindex: true };
const pages = [homePage, ...articles];
const pagePaths = new Set(pages.map(page => page.path));
const aliases = redirects().filter(([path]) => !pagePaths.has(path));

const homeBody = home();
const indexEntries = [searchEntry(homePage, homeBody)];
output('/', layout(homePage.title, homeBody, '', false, homePage));
if (homeSource) asset(homePage.raw, sourceMarkdown(homePage));
for (const [index, route] of routes.entries()) {
  const page = articles[index];
  const body = markdown(route.content, route.source);
  indexEntries.push(searchEntry(page, body));
  asset(page.raw, sourceMarkdown(route));
  output(route.path, layout(route.title,
    article(route, body, renderLearn(route, routes)),
    route.section, Boolean(route.questions), page));
}
output(search.path, layout(search.title, searchPage(), 'search', false, search));
asset('/search-index.json', JSON.stringify(indexEntries));
write(resolve('.generated/404.html'), layout('Page not found', notFound(), '', false, { noindex: true, compact: true }));
for (const [path, target] of aliases) output(path, redirectPage(target));
writeDiscovery(pages, asset);
console.log(`Generated ${pages.length} pages, ${articles.length + Number(Boolean(homeSource))} Markdown files, and ${aliases.length} redirects.`);
