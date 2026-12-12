import { icon } from '../shared/icons.mjs';

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };
const plain = html => html
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
  .replace(/<[^>]*>/g, ' ')
  .replace(/&(amp|lt|gt|quot|#39);/g, (_, name) => entities[name])
  .replace(/\s+/g, ' ').trim();

export function searchEntry(page, html) {
  const fragments = html.split(/<h[234] id="([^"]+)">([\s\S]*?)<\/h[234]>/);
  const sections = [{ text: plain(fragments[0]) }];
  for (let i = 1; i < fragments.length; i += 3) {
    sections.push({ id: fragments[i], title: plain(fragments[i + 1]), text: plain(fragments[i + 2]) });
  }
  for (const question of page.questions ?? []) sections.push({ text: question.prompt });
  return { path: page.path, title: page.title, description: page.description, section: page.section, sections };
}

export function searchPage() {
  return `<main id="main" tabindex="0" class="search-page">
    <header class="article-header"><h1>Search Kalm</h1></header>
    <form class="search-form" role="search" action="/search/">
      <label class="sr-only" for="site-query">Search Kalm</label>
      <input id="site-query" name="q" type="search" placeholder="Search docs, examples, and lessons" autocomplete="off">
      <button class="button primary" type="submit">${icon('search')} Search</button>
    </form>
    <p class="search-status" role="status" aria-live="polite"></p>
    <ol class="search-results" aria-label="Search results"></ol>
    <button class="button search-more" type="button" hidden>Show more results</button>
    <noscript><p>Enable JavaScript to search the site.</p></noscript>
  </main>`;
}

export function searchDialog() {
  return `<dialog class="search-dialog" aria-labelledby="search-dialog-title">
    <div class="search-dialog-header">
      <h2 id="search-dialog-title">Search Kalm</h2>
      <button type="button" class="search-close" aria-label="Close search">${icon('x')}</button>
    </div>
    <form class="search-form" role="search" action="/search/">
      <label class="sr-only" for="dialog-query">Search Kalm</label>
      ${icon('search')}
      <input id="dialog-query" name="q" type="search" placeholder="Search docs, examples, and lessons" autocomplete="off" autofocus>
      <button class="sr-only" type="submit">Search</button>
    </form>
    <fieldset class="search-filters">
      <legend class="sr-only">Search in</legend>
      <label><input type="radio" name="search-section" value="all" checked><span>All</span></label>
      <label><input type="radio" name="search-section" value="docs"><span>Docs</span></label>
      <label><input type="radio" name="search-section" value="examples"><span>Examples</span></label>
      <label><input type="radio" name="search-section" value="learn"><span>Learn</span></label>
    </fieldset>
    <div class="search-dialog-content">
      <p class="search-status" role="status" aria-live="polite"></p>
      <ol class="search-results" aria-label="Search results"></ol>
      <button class="button search-more" type="button" hidden>Show more results</button>
    </div>
  </dialog>`;
}
