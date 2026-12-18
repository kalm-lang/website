import { gsap } from 'gsap';

const homeContent = '.hero h1, .hero-description, .hero .actions .button, .hero-sample, .notes-section .section-heading, .feature, .start-box .section-heading, .start-content > *';
const homeIntroTargets = '.setup-wizard, .setup-welcome, .setup-welcome-line, .setup-wizard-inner, ' + homeContent;

let homeArrival: gsap.core.Timeline | undefined;

function clearHomeArrival() {
  if (homeArrival) {
    homeArrival.kill();
    gsap.set(homeIntroTargets, { clearProps: 'opacity,visibility,transform,filter' });
  }
  document.querySelector('.setup-wizard')?.removeAttribute('data-welcome');
  delete document.documentElement.dataset.homeIntro;
  homeArrival = undefined;
}

function addScrollArrival(timeline: gsap.core.Timeline, setupWizard: HTMLElement | null) {
  // Read all positions before GSAP applies any transforms.
  const surface = document.scrollingElement ?? document.documentElement;
  const height = surface.clientHeight;
  const atBottom = surface.scrollHeight - height - surface.scrollTop <= 2;
  const origin = atBottom ? height : height / 2;
  const elements = [...document.querySelectorAll<HTMLElement>(homeContent)];
  if (setupWizard) elements.push(setupWizard);
  const entries = elements.map(element => {
    const bounds = element.getBoundingClientRect();
    return { element, offset: bounds.top + bounds.height / 2 - origin };
  });
  const distances = entries.map(({offset}) => Math.abs(offset));
  const nearest = Math.min(...distances);
  const spread = Math.max(1, height, Math.max(...distances) - nearest);
  for (const {element, offset} of entries) {
    const delay = .85 * (Math.abs(offset) - nearest) / spread;
    const y = offset < 0 ? 22 : -22;
    // Keep visibility until the timeline removes the initial CSS hiding rule.
    timeline.fromTo(element, { autoAlpha: 0, y },
      { autoAlpha: 1, y: 0, duration: .65, clearProps: 'transform' }, delay);
  }
}

function animateHomeArrival(fromTop = false) {
  const setupWizard = document.querySelector<HTMLElement>('.setup-wizard:not([hidden]):not([data-dismissed])');
  const welcome = setupWizard?.dataset.welcome === 'true';
  homeArrival = gsap.timeline({
    defaults: { ease: 'power3.out' },
    onComplete: () => {
      gsap.set(homeIntroTargets, { clearProps: 'opacity,visibility,transform,filter' });
      setupWizard?.removeAttribute('data-welcome');
      delete document.documentElement.dataset.homeIntro;
      homeArrival = undefined;
    },
  });
  if (!fromTop && window.scrollY > 2) {
    setupWizard?.removeAttribute('data-welcome');
    addScrollArrival(homeArrival, setupWizard);
    homeArrival.timeScale(1.4);
    return;
  }
  homeArrival
    .fromTo('.hero h1',
      { autoAlpha: 0, y: 34, filter: 'blur(8px)' },
      { autoAlpha: 1, y: 0, filter: 'blur(0px)', duration: 0.85 },
    )
    .fromTo('.hero-description',
      { autoAlpha: 0, y: 22 },
      { autoAlpha: 1, y: 0, duration: 0.62 },
      '-=0.48',
    )
    .fromTo('.hero .actions .button',
      { autoAlpha: 0, y: 18 },
      { autoAlpha: 1, y: 0, duration: 0.56, stagger: 0.1 },
      '-=0.38',
    )
    .fromTo('.hero-sample',
      { autoAlpha: 0, y: 38, scale: 0.965, rotateY: -5, transformPerspective: 1200 },
      { autoAlpha: 1, y: 0, scale: 1, rotateY: 0, duration: 1 },
      '-=0.82',
    )
    .fromTo('.notes-section .section-heading, .feature',
      { autoAlpha: 0, y: 24 },
      { autoAlpha: 1, y: 0, duration: 0.65, stagger: 0.075 },
      '-=0.35',
    )
    .fromTo('.start-box .section-heading, .start-content > *',
      { autoAlpha: 0, y: 22 },
      { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.1 },
      '-=0.3',
    );
  if (setupWizard) {
    homeArrival.fromTo(setupWizard,
      { autoAlpha: 0, y: -12 },
      { autoAlpha: 1, y: 0, duration: 0.58 },
      0.1,
    );
    if (welcome) {
      homeArrival
        .fromTo(setupWizard.querySelector('.setup-welcome'),
          { autoAlpha: 0, y: 8, filter: 'blur(5px)', scale: 0.98 },
          { autoAlpha: 1, y: 0, filter: 'blur(0px)', scale: 1, duration: 0.7, ease: 'power3.out' },
          '<+=0.06',
        )
        .to({}, { duration: 1.0 })
        .to(setupWizard.querySelector('[data-welcome-line="welcome"]'),
          { autoAlpha: 0, y: -12, filter: 'blur(4px)', duration: 0.48, ease: 'power2.inOut' },
        )
        .fromTo(setupWizard.querySelector('[data-welcome-line="setup"]'),
          { autoAlpha: 0, y: 14, filter: 'blur(4px)' },
          { autoAlpha: 1, y: 0, filter: 'blur(0px)', duration: 0.68, ease: 'power2.out' },
          '-=0.18',
        )
        .to({}, { duration: 1.6 })
        .to(setupWizard.querySelector('[data-welcome-line="setup"]'),
          { autoAlpha: 0, y: -10, filter: 'blur(3px)', duration: 0.58, ease: 'power2.inOut' },
        )
        .fromTo(setupWizard.querySelector('.setup-wizard-inner'),
          { autoAlpha: 0, y: 12 },
          { autoAlpha: 1, y: 0, duration: 0.62, ease: 'power2.out' },
          '-=0.2',
        )
        .call(() => {
          setupWizard.removeAttribute('data-welcome');
        });
    }
  }
  homeArrival.timeScale(3.2);
}

export function enhanceHomeNavigation() {
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let leaving = false;
  const native = 'onpageswap' in window && CSS.supports('view-transition-name', 'page-content');
  window.addEventListener('kalm-home-navigation', ((
    event: CustomEvent<{ event: MouseEvent; url: string }>,
  ) => {
    const url = new URL(event.detail.url);
    if (url.origin !== location.origin) return;
    if (location.pathname === '/' && url.origin === location.origin && url.pathname !== '/') clearHomeArrival();
    if ((native && url.origin === location.origin) || reduced()) return;
    event.detail.event.preventDefault();
    if (leaving) return;
    leaving = true;
    const dialog = document.querySelector('dialog[open] .card-turn-back');
    const target = dialog || [
      document.querySelector('#main'),
      document.querySelector('.setup-wizard'),
    ];
    const scrollbar = document.querySelector('.document-scrollbar');
    gsap.to(target, {
      opacity: 0,
      y: -5,
      duration: 0.16,
      ease: 'power2.in',
      onComplete: () => location.assign(event.detail.url),
    });
    gsap.to(scrollbar, { opacity: 0, duration: 0.16, ease: 'power2.in' });
  }) as EventListener);
  window.addEventListener('kalm-home-replay', () => {
    if (location.pathname !== '/') return;
    clearHomeArrival();
    if (!reduced()) animateHomeArrival(true);
  });
  if (location.pathname === '/') {
    const start = () => requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!document.documentElement.hasAttribute('data-home-intro')) return;
      if (leaving || reduced()) clearHomeArrival();
      else animateHomeArrival();
    }));
    // History and fragment scrolling can finish after the initial script runs.
    if (document.readyState === 'complete') start();
    else window.addEventListener('pageshow', start, { once: true });
    window.addEventListener('pagehide', clearHomeArrival);
  }
  try {
    const path = sessionStorage.getItem('kalm-home-arrival');
    sessionStorage.removeItem('kalm-home-arrival');
    if (location.pathname !== '/' && path === location.pathname && !native && !reduced()) {
      gsap.from('#main', {
        opacity: 0,
        y: 5,
        duration: 0.22,
        ease: 'power2.out',
        clearProps: 'opacity,transform',
      });
      gsap.from('.document-scrollbar', {
        opacity: 0,
        duration: 0.22,
        clearProps: 'opacity',
      });
    }
  } catch {
    /* No arrival animation is required for navigation to work. */
  }
  window.addEventListener('pageshow', (event) => {
    leaving = false;
    if (!event.persisted) return;
    const pageElements = '#main, .setup-wizard, dialog .card-turn-back';
    gsap.killTweensOf(pageElements);
    gsap.set(pageElements, { clearProps: 'opacity,transform' });
    gsap.killTweensOf('.document-scrollbar');
    gsap.set('.document-scrollbar', { clearProps: 'opacity' });
  });
}
