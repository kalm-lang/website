export function installHomeNavigation() {

  const accept = (event) => {
    const link =
      event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (
      !link ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.defaultPrevented ||
      link.target ||
      link.hasAttribute('download')
    )
      return null;
    const target = new URL(link.href);
    if (target.protocol !== 'http:' && target.protocol !== 'https:') return null;
    if (
      target.origin === location.origin &&
      target.pathname === location.pathname &&
      target.search === location.search
    ) {
      // The home link otherwise reloads the page and restarts the intro animation.
      if (location.pathname === '/' && link.classList.contains('brand')) {
        event.preventDefault();
        window.scrollTo({
          top: 0,
          behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        });
        window.dispatchEvent(new Event('kalm-home-replay'));
      }
      return null;
    }
    return target;
  };
  document.addEventListener('click', (event) => {
    const target = accept(event);
    if (!target) return;
    if (target.origin !== location.origin) return;
    if (target.pathname === '/search/' &&
        document.querySelector('.search-dialog')?.open) return;
    if (target.origin === location.origin) {
      try {
        sessionStorage.setItem('kalm-home-arrival', target.pathname);
        if (location.pathname === '/' && target.pathname !== '/') {
          sessionStorage.setItem('kalm-home-to-section', target.pathname);
        }
      } catch {
        /* Optional arrival motion. */
      }
    }
    window.dispatchEvent(
      new CustomEvent('kalm-home-navigation', { detail: { event, url: target.href } }),
    );
  });
  // History restores may arrive without a native view transition, including
  // when a document is restored from the back-forward cache.
  let historyArrival;
  const animateHistoryArrival = () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const main = document.querySelector('#main');
    if (!main?.animate) return;
    historyArrival?.cancel();
    historyArrival = main.animate(
      [{opacity: 0, transform: 'translateY(5px)'}, {opacity: 1, transform: 'translateY(0)'}],
      {duration: 240, easing: 'cubic-bezier(.22,.75,.25,1)'}
    );
  };
  const hasPageReveal = 'onpagereveal' in window;
  if (hasPageReveal) {
    window.addEventListener('pagereveal', (event) => {
      const navigation = performance.getEntriesByType('navigation')[0];
      if (!event.viewTransition && (event.activation?.navigationType === 'traverse' ||
          navigation?.type === 'back_forward')) animateHistoryArrival();
    });
  }
  window.addEventListener('pageshow', (event) => {
    if (!hasPageReveal && event.persisted) animateHistoryArrival();
  });
  window.addEventListener('pagehide', () => historyArrival?.cancel());
}
