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
  // A home return or history traversal can arrive without a native transition.
  let fallbackArrival;
  const animateFallbackArrival = () => {
    if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const main = document.querySelector('#main');
    if (!main?.animate) return;
    fallbackArrival?.cancel();
    fallbackArrival = main.animate(
      [{opacity: 0, transform: 'translateY(5px)'}, {opacity: 1, transform: 'translateY(0)'}],
      {duration: 240, easing: 'cubic-bezier(.22,.75,.25,1)'}
    );
  };
  const returningHome = () => document.documentElement.hasAttribute('data-home-return');
  const hasPageReveal = 'onpagereveal' in window;
  if (hasPageReveal) {
    window.addEventListener('pagereveal', (event) => {
      const navigation = performance.getEntriesByType('navigation')[0];
      const traversing = window.navigation?.activation?.navigationType === 'traverse' ||
        navigation?.type === 'back_forward';
      if (!returningHome() && !traversing) return;
      if (event.viewTransition) {
        event.viewTransition.ready.catch(animateFallbackArrival);
      } else {
        animateFallbackArrival();
      }
    });
  } else {
    window.addEventListener('pageshow', (event) => {
      const navigation = performance.getEntriesByType('navigation')[0];
      if (returningHome() || event.persisted || navigation?.type === 'back_forward') animateFallbackArrival();
    });
  }
  window.addEventListener('pagehide', () => {
    fallbackArrival?.cancel();
    delete document.documentElement.dataset.homeReturn;
  });
}
