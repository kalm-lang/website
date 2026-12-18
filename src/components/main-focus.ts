export function enhanceMainFocus() {
  const main = document.querySelector<HTMLElement>('#main');
  const skip = document.querySelector<HTMLAnchorElement>('.skip-link');
  if (!main) return;
  let skipping = false;

  document.addEventListener('pointerdown', () => {
    delete main.dataset.mainFocus;
  }, { passive: true });
  main.addEventListener('focus', () => {
    if (skipping) main.dataset.mainFocus = '';
  });
  main.addEventListener('blur', () => { delete main.dataset.mainFocus; });
  skip?.addEventListener('click', event => {
    event.preventDefault();
    skipping = true;
    main.focus({ preventScroll: true });
    main.dataset.mainFocus = '';
    skipping = false;
    main.scrollIntoView({ block: 'start', behavior: 'instant' });
  });
}
