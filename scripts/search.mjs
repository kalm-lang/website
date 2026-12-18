import { icon } from '../shared/icons.mjs';
import { dialogMorphEffects } from './dialog-morph.mjs';

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };
const plain = html => html
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
  .replace(/<[^>]*>/g, ' ')
  .replace(/&(amp|lt|gt|quot|#39);/g, (_, name) => entities[name])
  .replace(/&#(x[\da-f]+|\d+);/gi, (match, value) => {
    const code = value[0].toLowerCase() === 'x' ? parseInt(value.slice(1), 16) : parseInt(value, 10);
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : match;
  })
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
  return `<main id="main" tabindex="-1" class="search-page">
    <h1 class="sr-only">Search</h1>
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

function searchDialogHeader() {
  return `<header class="search-dialog-header">
    <form class="search-form" role="search" action="/search/">
    <label class="sr-only" for="dialog-query">Search Kalm</label>
    <div class="search-input-wrap">
      ${icon('search')}
      <input id="dialog-query" name="q" type="search" placeholder="Search Kalm" autocomplete="off">
    </div>
    <button type="button" class="search-close" aria-label="Close search">${icon('x')}</button>
    <button class="sr-only" type="submit">Search</button>
    </form>
  </header>`;
}

export function searchDialog() {
  return `<dialog class="search-dialog" aria-label="Search Kalm">
    ${dialogMorphEffects('search')}
    <div class="search-dialog-surface">
    ${searchDialogHeader()}
    <div class="search-dialog-body" hidden>
      <div class="search-toolbar">
        <fieldset class="search-filters">
          <legend class="sr-only">Search in</legend>
          <label><input type="radio" name="search-section" value="all" checked><span>All</span></label>
          <label><input type="radio" name="search-section" value="docs"><span>Docs</span></label>
          <label><input type="radio" name="search-section" value="examples"><span>Examples</span></label>
          <label><input type="radio" name="search-section" value="learn"><span>Learn</span></label>
        </fieldset>
        <p class="search-result-count" aria-live="polite" aria-atomic="true"></p>
      </div>
      <div class="search-dialog-content">
        <p class="search-status" role="status" aria-live="polite" hidden></p>
        <ol class="search-results" aria-label="Search results"></ol>
        <button class="button search-more" type="button" hidden>Show more results</button>
      </div>
    </div></div>
  </dialog>`;
}
