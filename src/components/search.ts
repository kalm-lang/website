import {gsap} from 'gsap';
import {DialogMorph} from './dialog-morph';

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
  const dialog = document.querySelector<HTMLDialogElement>('.search-dialog');
  if (!dialog) return;
  const form = dialog.querySelector<HTMLFormElement>('.search-form')!;
  const input = form.querySelector<HTMLInputElement>('input')!;
  const closeButton = form.querySelector<HTMLButtonElement>('.search-close')!;
  const trigger = document.querySelector<HTMLAnchorElement>('.nav-search')!;
  const status = dialog.querySelector<HTMLElement>('.search-status')!;
  const resultCount = dialog.querySelector<HTMLElement>('.search-result-count')!;
  const list = dialog.querySelector<HTMLOListElement>('.search-results')!;
  const more = dialog.querySelector<HTMLButtonElement>('.search-more')!;
  const body = dialog.querySelector<HTMLElement>('.search-dialog-body')!;
  const filters = dialog.querySelector<HTMLFieldSetElement>('.search-filters')!;
  const surface = dialog.querySelector<HTMLElement>('.search-dialog-surface')!;
  const effects = dialog.querySelector<HTMLElement>('.dialog-morph-effects')!;
  const morphLabel = dialog.querySelector<HTMLElement>('.dialog-morph-label')!;
  const morph = new DialogMorph({dialog, surface, label: morphLabel,
    rays: dialog.querySelector<SVGSVGElement>('.dialog-morph-rays')!,
    rayWindow: dialog.querySelector<HTMLElement>('.dialog-morph-ray-window')!});
  let animation: gsap.core.Timeline | undefined;
  let closing = false;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let returnFocus: HTMLElement | null = null;
  let index: Promise<Entry[]> | undefined;
  let revision = 0;
  let timer = 0;
  let limit = 15;
  let results: ReturnType<typeof rank> = [];
  const root = document.documentElement;
  let resize: gsap.core.Tween | undefined;
  let bodyFade: gsap.core.Tween | undefined;
  const surfaceMorphProps = 'transform,borderRadius,borderTopLeftRadius,borderTopRightRadius,borderBottomLeftRadius,borderBottomRightRadius,backgroundColor,borderColor,boxShadow';

  const matchCorners = (timeline: gsap.core.Timeline, opening: boolean, surfaceRadius: number) => {
    const buttonRadius = parseFloat(getComputedStyle(trigger).borderTopLeftRadius) || 0;
    const ease = gsap.parseEase('power3.inOut');
    timeline.eventCallback('onUpdate', () => {
      const start = opening ? .06 : .1;
      const duration = opening ? .6 : .54;
      const progress = ease(Math.max(0, Math.min(1, (timeline.time() - start) / duration)));
      const radius = opening
        ? buttonRadius + (surfaceRadius - buttonRadius) * progress
        : surfaceRadius + (buttonRadius - surfaceRadius) * progress;
      const scaleX = Number(gsap.getProperty(surface, 'scaleX')) || 1;
      const scaleY = Number(gsap.getProperty(surface, 'scaleY')) || 1;
      surface.style.borderRadius = `${radius / scaleX}px / ${radius / scaleY}px`;
    });
  };

  const updateSize = (update: () => void) => {
    if (!dialog.open || closing || reducedMotion.matches) { update(); return; }
    if (animation?.isActive()) {
      const active = animation;
      const current = revision;
      const complete = active.eventCallback('onComplete') as (() => void) | null;
      active.eventCallback('onComplete', () => {
        complete?.();
        if (current === revision && dialog.open && !closing) updateSize(update);
      });
      return;
    }
    const start = surface.getBoundingClientRect().height;
    resize?.kill();
    delete dialog.dataset.resizing;
    gsap.set(surface, {clearProps: 'height'});
    update();
    const end = surface.getBoundingClientRect().height;
    if (Math.abs(end - start) < 1) return;
    dialog.dataset.resizing = '';
    resize = gsap.fromTo(surface, {height: start}, {height: end, duration: .3,
      ease: 'power2.inOut', onComplete: () => {
        gsap.set(surface, {clearProps: 'height'});
        delete dialog.dataset.resizing;
        resize = undefined;
      }});
  };

  const setStatus = (message: string) => {
    status.textContent = message;
    status.hidden = !message;
  };

  const syncPanel = (query: string) => {
    const hasQuery = Boolean(query.trim());
    dialog.toggleAttribute('data-has-query', hasQuery);
    dialog.toggleAttribute('data-query-pending', hasQuery);
    closeButton.setAttribute('aria-label', 'Close search');
  };

  const closeSearch = (restoreFocus = true) => {
    if (closing) return;
    clearTimeout(timer);
    ++revision;
    if (location.pathname === '/search/') {
      location.replace('/');
      return;
    }
    const finish = () => {
      if (dialog.open) dialog.close();
      resize?.kill();
      bodyFade?.kill();
      body.inert = false;
      delete dialog.dataset.resizing;
      gsap.set(surface, {clearProps: `height,opacity,${surfaceMorphProps}`});
      gsap.set(morphLabel, {clearProps: 'all'});
      gsap.set([form, body], {clearProps: 'opacity,transform'});
      effects.hidden = true;
      delete trigger.dataset.searchMorph;
      gsap.set(body, {clearProps: 'opacity'});
      body.hidden = true;
      input.value = '';
      syncPanel('');
      setQueryInUrl('');
      list.replaceChildren();
      resultCount.textContent = '';
      setStatus('');
      more.hidden = true;
      closing = false;
      dialog.style.removeProperty('--dialog-backdrop-progress');
      if (!document.querySelector('dialog[open]')) {
        delete root.dataset.dialogOpen;
        root.style.removeProperty('--dialog-scrollbar-gap');
      }
      if (restoreFocus) {
        if (returnFocus?.closest('[inert]')) returnFocus = document.querySelector('.menu-button');
        returnFocus?.focus({ preventScroll: true });
      }
      returnFocus = null;
    };
    closing = dialog.open;
    const bounds = trigger.getBoundingClientRect();
    if (!dialog.open || reducedMotion.matches || !bounds.width || !bounds.height) {
      animation?.kill();
      finish();
    } else if (animation?.isActive() && animation.time() === 0) {
      animation.kill();
      finish();
    } else if (animation?.isActive()) {
      animation.eventCallback('onComplete', null);
      animation.eventCallback('onReverseComplete', finish);
      animation.timeScale(1.5).reverse();
    }
    else {
      animation?.kill();
      resize?.kill();
      gsap.set(surface, {clearProps: 'height,opacity,transform'});
      const radius = parseFloat(getComputedStyle(surface).borderTopLeftRadius) || 0;
      const reveal = morph.prepare(trigger, bounds);
      trigger.dataset.searchMorph = '';
      effects.hidden = false;
      gsap.set(morphLabel, {opacity: 0});
      animation = gsap.timeline({onComplete: finish});
      morph.closing(animation, reveal, [form, body]);
      animation.to(surface, {opacity: 0, duration: .16, ease: 'power2.inOut'}, .48);
      matchCorners(animation, false, radius);
      animation.timeScale(1.4);
    }
  };

  const openSearch = (query?: string, launcher = document.activeElement) => {
    if (query !== undefined) input.value = query;
    syncPanel(input.value);
    if (!dialog.open || closing) {
      closing = false;
      returnFocus = launcher instanceof HTMLElement ? launcher : trigger;
      animation?.kill();
      root.style.setProperty('--dialog-scrollbar-gap', `${Math.max(0, innerWidth - root.clientWidth)}px`);
      root.dataset.dialogOpen = '';
      const bounds = trigger.getBoundingClientRect();
      gsap.set(dialog, { '--dialog-backdrop-progress': reducedMotion.matches ? 1 : 0 });
      if (!dialog.open) dialog.showModal();
      if (!reducedMotion.matches && bounds.width && bounds.height) {
        const radius = parseFloat(getComputedStyle(surface).borderTopLeftRadius) || 0;
        const reveal = morph.prepare(trigger, bounds);
        trigger.dataset.searchMorph = '';
        effects.hidden = false;
        gsap.set(surface, {transformOrigin: '0 0', ...reveal.launch});
        animation = gsap.timeline({onComplete: () => {
          effects.hidden = true;
          gsap.set(surface, {clearProps: surfaceMorphProps});
          gsap.set([form, body], {clearProps: 'opacity,transform'});
          animation = undefined;
        }});
        morph.opening(animation, reveal, [form, body], [], {sunbeams: false});
        animation.fromTo(surface, {opacity: 0}, {opacity: 1, duration: .16, ease: 'power2.out'}, 0);
        matchCorners(animation, true, radius);
        animation.timeScale(1.35);
      } else gsap.set(dialog, {'--dialog-backdrop-progress': 1});
    }
    input.focus({preventScroll: true});
  };

  const setQueryInUrl = (query: string) => {
    const url = new URL(location.href);
    const next = query.trim();
    if (next) url.searchParams.set('q', next);
    else url.searchParams.delete('q');
    history.replaceState(history.state, '', url);
  };

  const restoreFromUrl = () => {
    const query = new URL(location.href).searchParams.get('q') ?? '';
    const hasQuery = Boolean(query.trim());
    const shouldOpen = hasQuery || location.pathname === '/search/';
    input.value = query;
    if (location.pathname === '/search/') {
      document.querySelector<HTMLElement>('.search-page')?.setAttribute('hidden', '');
    }
    if (shouldOpen) {
      if (!dialog.open) openSearch(query, trigger);
      syncPanel(query);
      if (hasQuery) void run();
    } else {
      closeSearch(false);
      void run();
    }
  };

  const show = (start = 0) => {
    const fragment = document.createDocumentFragment();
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
      fragment.append(result);
    }
    if (start) list.append(fragment);
    else {
      list.replaceChildren(fragment);
      dialog.querySelector<HTMLElement>('.search-dialog-content')!.scrollTop = 0;
    }
    more.hidden = results.length <= limit;
  };

  const run = async () => {
    const current = ++revision;
    const query = input.value.trim();
    limit = 15;
    if (!query) {
      const clear = () => {
        results = [];
        show();
        resultCount.textContent = '';
        setStatus('');
        body.hidden = true;
        gsap.set(body, {clearProps: 'opacity'});
      };
      bodyFade?.kill();
      if (!body.hidden && dialog.open && !reducedMotion.matches) {
        body.inert = true;
        bodyFade = gsap.to(body, {opacity: 0, duration: .12, ease: 'power2.in', onComplete: () => {
          updateSize(clear);
          body.inert = false;
        }});
      } else { updateSize(clear); body.inert = false; }
      return;
    }
    const loadingTimer = window.setTimeout(() => {
      if (current === revision && !list.children.length) updateSize(() => {
        body.hidden = false;
        setStatus('Searching…');
      });
    }, 300);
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
      const selected = filters.querySelector<HTMLInputElement>('input:checked')?.value ?? 'all';
      results = rank(selected === 'all' ? entries : entries.filter(entry => entry.section === selected), query);
      bodyFade?.kill();
      body.inert = false;
      gsap.set(body, {clearProps: 'opacity'});
      updateSize(() => {
        body.hidden = false;
        resultCount.textContent = `${results.length} ${results.length === 1 ? 'result' : 'results'}`;
        setStatus(results.length ? '' : 'No results. Try a different term or a shorter query.');
        show();
      });
    } catch {
      if (current === revision) {
        updateSize(() => {
          body.hidden = false;
          results = [];
          show();
          resultCount.textContent = '';
          setStatus('Search is unavailable. Submit your search to try again.');
        });
      }
    } finally {
      clearTimeout(loadingTimer);
    }
  };

  form.addEventListener('submit', event => {
    event.preventDefault();
    clearTimeout(timer);
    setQueryInUrl(input.value);
    syncPanel(input.value);
    void run();
  });
  input.addEventListener('input', () => {
    ++revision;
    clearTimeout(timer);
    syncPanel(input.value);
    if (!input.value.trim()) {
      void run();
      setQueryInUrl('');
      return;
    }
    timer = window.setTimeout(() => {
      setQueryInUrl(input.value);
      void run();
    }, 220);
  });
  filters.addEventListener('change', () => { clearTimeout(timer); void run(); });
  more.addEventListener('click', () => {
    const start = limit;
    limit += 15;
    updateSize(() => show(start));
    list.children[start]?.querySelector('a')?.focus();
  });
  document.addEventListener('click', event => {
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
      event.shiftKey || event.altKey || link.target || link.hasAttribute('download')) return;
    const url = new URL(link.href);
    if (url.origin !== location.origin || url.pathname !== '/search/') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const query = new URL(location.href).searchParams.get('q');
    openSearch(query ?? undefined, link);
    if (input.value.trim()) void run();
  }, true);
  document.addEventListener('keydown', event => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'k') return;
    event.preventDefault();
    if (dialog.open) {
      input.focus();
      input.select();
      return;
    }
    const query = new URL(location.href).searchParams.get('q') ?? undefined;
    openSearch(query);
    if (input.value.trim()) void run();
  });
  closeButton.addEventListener('click', () => closeSearch());
  const handleEscape = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeSearch();
    }
  };
  dialog.addEventListener('keydown', handleEscape);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    closeSearch();
  });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = surface.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeSearch();
  });
  window.addEventListener('popstate', restoreFromUrl);
  restoreFromUrl();
}
