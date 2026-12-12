type Section = { id?: string; title?: string; text: string };
type Entry = { path: string; title: string; description: string; section?: string; sections: Section[] };
const normalize = (text: string) => text.toLowerCase().normalize('NFKC');
const words = (text: string) => normalize(text).match(/[\p{L}\p{N}_]+/gu) ?? [];
const label = { docs: 'Documentation', examples: 'Example', learn: 'Learn' };

function rank(entries: Entry[], query: string) {
  const phrase = normalize(query);
  const terms = [...new Set(words(query))];
  if (!terms.length) return [];
  return entries.flatMap(entry => {
    const title = normalize(entry.title);
    const overview = normalize(entry.description + ' ' + entry.path);
    const sections = entry.sections.map(section => ({
      section,
      text: normalize((section.title ?? '') + ' ' + section.text),
    }));
    if (!terms.every(term => title.includes(term) || overview.includes(term) ||
      sections.some(section => section.text.includes(term)))) return [];
    let best: Section | undefined;
    let bestScore = 0;
    for (const { section, text } of sections) {
      const heading = normalize(section.title ?? '');
      const score = terms.reduce((sum, term) =>
        sum + (heading.includes(term) ? 7 : text.includes(term) ? 2 : 0), 0) +
        (text.includes(phrase) ? 5 : 0);
      if (score > bestScore) {
        best = section;
        bestScore = score;
      }
    }
    const score = bestScore + (title === phrase ? 80 : title.includes(phrase) ? 36 : 0) +
      terms.reduce((sum, term) => sum + (title.includes(term) ? 12 : overview.includes(term) ? 3 : 0), 0);
    const body = best?.text || entry.description;
    const offset = Math.max(0, normalize(body).indexOf(terms[0]) - 45);
    const end = offset + 175;
    const excerpt = (offset ? '…' : '') + body.slice(offset, end).trim() + (end < body.length ? '…' : '');
    return [{ entry, best, score, excerpt }];
  }).sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title));
}

export function enhanceSearch() {
  const form = document.querySelector<HTMLFormElement>('.search-form');
  if (!form) return;
  const input = form.querySelector<HTMLInputElement>('input')!;
  const status = document.querySelector<HTMLElement>('.search-status')!;
  const list = document.querySelector<HTMLOListElement>('.search-results')!;
  const more = document.querySelector<HTMLButtonElement>('.search-more')!;
  let index: Promise<Entry[]> | undefined;
  let revision = 0;
  let timer = 0;
  let limit = 15;
  let results: ReturnType<typeof rank> = [];

  const show = (start = 0) => {
    if (!start) list.replaceChildren();
    for (const { entry, best, excerpt } of results.slice(start, limit)) {
      const result = document.createElement('li');
      const link = document.createElement('a');
      link.href = entry.path + (best?.id ? '#' + best.id : '');
      link.textContent = best?.title ? `${entry.title} › ${best.title}` : entry.title;
      const category = document.createElement('span');
      category.textContent = label[entry.section as keyof typeof label] ?? 'Site';
      const description = document.createElement('p');
      description.textContent = excerpt;
      result.append(category, link, description);
      list.append(result);
    }
    more.hidden = results.length <= limit;
  };

  const run = async (updateUrl = true) => {
    const current = ++revision;
    const query = input.value.trim();
    if (updateUrl) {
      const url = new URL(location.href);
      if (query) url.searchParams.set('q', query);
      else url.searchParams.delete('q');
      history.replaceState(history.state, '', url);
    }
    results = [];
    limit = 15;
    show();
    if (!query) {
      status.textContent = 'Try “nullable”, “formatter”, or “Java”.';
      return;
    }
    status.textContent = 'Searching…';
    try {
      index ??= fetch('/search-index.json').then(response => {
        if (!response.ok) throw new Error('Search index unavailable');
        return response.json() as Promise<Entry[]>;
      }).catch(error => {
        index = undefined;
        throw error;
      });
      const entries = await index;
      if (current !== revision) return;
      results = rank(entries, query);
      status.textContent = results.length
        ? `${results.length} ${results.length === 1 ? 'result' : 'results'}`
        : 'No results. Try a different term or a shorter query.';
      show();
    } catch {
      if (current === revision) status.textContent = 'Search is unavailable. Submit your search to try again.';
    }
  };

  form.addEventListener('submit', event => { event.preventDefault(); clearTimeout(timer); void run(); });
  input.addEventListener('input', () => {
    ++revision;
    clearTimeout(timer);
    timer = window.setTimeout(() => void run(), 140);
  });
  more.addEventListener('click', () => {
    const start = limit;
    limit += 15;
    show(start);
    list.children[start]?.querySelector('a')?.focus();
  });
  const restore = () => {
    clearTimeout(timer);
    input.value = new URL(location.href).searchParams.get('q') ?? '';
    void run(false);
  };
  window.addEventListener('popstate', restore);
  restore();
}
