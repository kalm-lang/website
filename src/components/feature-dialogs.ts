import {gsap} from 'gsap';
import {Flip} from 'gsap/Flip';
import {finishComparisonResize} from './code-compare';

gsap.registerPlugin(Flip);

export function enhanceFeatureDialogs() {
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const openingDuration = .34;
  const closingDuration = .28;
  document.querySelectorAll<HTMLDialogElement>('dialog.feature-dialog').forEach(dialog => {
    dialog.dataset.cardEnhanced = '';
    const trigger = document.querySelector<HTMLElement>('[aria-controls="' + dialog.id + '"]')!;
    const card = trigger.closest<HTMLElement>('.feature')!;
    const surface = document.createElement('div');
    surface.className = 'card-turn-surface';
    const back = document.createElement('div');
    back.className = 'card-turn-back';
    const content = document.createElement('div');
    content.className = 'card-turn-content';
    content.append(...dialog.childNodes);
    back.append(content);
    const front = document.createElement('div');
    front.className = 'card-turn-front';
    front.setAttribute('aria-hidden', 'true');
    front.inert = true;
    surface.append(front, back);
    dialog.append(surface);
    let timeline: gsap.core.Timeline | undefined;
    let closing = false;
    let opening = false;

    const lockContent = () => {
      // Layout dimensions exclude the card's 3D rotation and perspective.
      gsap.set(content, { width: content.offsetWidth, height: content.offsetHeight });
    };
    const finishOpen = () => {
      opening = false;
      delete dialog.dataset.transition;
      // Allow code comparisons to resize the open dialog naturally.
      gsap.set(dialog, { clearProps: 'transform,width,height' });
      gsap.set(content, { clearProps: 'width,height' });
    };
    const finishClose = () => {
      timeline?.kill();
      timeline = undefined;
      // Restore the real card in the same task that removes the dialog from
      // the top layer. The native `close` event is queued, so deferring this
      // until that event briefly exposes the dashed placeholder.
      card.dataset.cardReturning = '';
      delete trigger.dataset.cardOpen;
      delete card.dataset.cardOpen;
      if (card.matches(':hover')) {
        card.addEventListener('pointerleave', () => delete card.dataset.cardReturning, { once: true });
      } else {
        requestAnimationFrame(() => delete card.dataset.cardReturning);
      }
      if (!document.querySelector('dialog.feature-dialog[open]')) {
        delete root.dataset.dialogOpen;
        root.style.removeProperty('--dialog-scrollbar-gap');
      }
      dialog.close();
    };
    const close = () => {
      if (!dialog.open || closing) return;
      closing = true;
      if (reduced.matches) { finishComparisonResize(dialog); finishClose(); return; }
      if (opening && timeline) {
        dialog.dataset.transition = 'closing';
        timeline.timeScale(openingDuration / closingDuration).reverse();
        return;
      }
      timeline?.kill();
      const bounds = dialog.getBoundingClientRect();
      finishComparisonResize(dialog);
      const targetBounds = card.getBoundingClientRect();
      // A modal dialog is centered by the browser while it is in the top
      // layer. Flip.fit can resolve that changing containing block to the
      // viewport origin, so pin its current rectangle and animate explicit
      // viewport coordinates back to the card instead.
      gsap.set(dialog, {
        position: 'fixed', margin: 0, left: bounds.left, top: bounds.top, right: 'auto', bottom: 'auto',
        width: bounds.width, height: bounds.height,
      });
      lockContent();
      dialog.dataset.transition = 'closing';
      timeline = gsap.timeline({ onComplete: finishClose });
      timeline.to(dialog, {
        left: targetBounds.left, top: targetBounds.top, width: targetBounds.width, height: targetBounds.height,
        duration: closingDuration, ease: 'power2.inOut',
      }, 0)
        .to(surface, { rotationY: 0, rotationZ: 0, borderRadius: getComputedStyle(card).borderRadius, duration: closingDuration, ease: 'power2.inOut' }, 0)
        .to(dialog, { '--backdrop-progress': 0, duration: closingDuration, ease: 'power2.inOut' }, 0);
    };
    const open = (event: Event) => {
      event.preventDefault();
      if (dialog.open) return;
      closing = false;
      opening = false;
      // The homepage intro animates each feature card for several seconds
      // when the setup welcome is shown. Freeze the clicked card at its final
      // layout position before measuring the Flip origin so it cannot drift
      // while the dialog is opening or closing.
      gsap.killTweensOf(card);
      gsap.set(card, { clearProps: 'opacity,transform,filter' });
      card.style.visibility = 'visible';
      delete card.dataset.cardReturning;
      const bounds = card.getBoundingClientRect();
      const cardRadius = getComputedStyle(card).borderRadius;
      const copy = trigger.cloneNode(true) as HTMLElement;
      ['id', 'aria-controls', 'href', 'aria-haspopup'].forEach(name => copy.removeAttribute(name));
      copy.className = 'card-face-summary';
      copy.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
      gsap.set(copy, { width: bounds.width - 2, height: bounds.height - 2 });
      front.replaceChildren(copy);
      root.style.setProperty('--dialog-scrollbar-gap', Math.max(0, innerWidth - root.clientWidth) + 'px');
      root.dataset.dialogOpen = '';
      trigger.dataset.cardOpen = '';
      card.dataset.cardOpen = '';
      gsap.set(dialog, { '--backdrop-progress': reduced.matches ? 1 : 0 });
      dialog.showModal();
      dialog.querySelector<HTMLElement>('.feature-close')?.focus({ preventScroll: true });
      if (reduced.matches) { gsap.set(surface, { rotationY: 180 }); return; }
      const modalBounds = dialog.getBoundingClientRect();
      gsap.set(dialog, { width: modalBounds.width, height: modalBounds.height });
      lockContent();
      const layoutState = Flip.getState(dialog);
      dialog.dataset.transition = 'opening';
      const target = Flip.fit(dialog, card, { getVars: true, scale: false })!;
      gsap.set(dialog, target as gsap.TweenVars);
      const startState = Flip.getState(dialog);
      Flip.fit(dialog, layoutState, { scale: false });
      gsap.set(surface, { rotationY: 0, rotationZ: 0, transformPerspective: 1400, borderRadius: cardRadius });
      opening = true;
      timeline = gsap.timeline({ onReverseComplete: finishClose, onComplete: finishOpen });
      timeline.add(Flip.from(startState, { duration: openingDuration, ease: 'power2.inOut', scale: false }), 0)
        .to(surface, { rotationY: 180, borderRadius: getComputedStyle(dialog).borderRadius, duration: openingDuration, ease: 'power2.inOut' }, 0)
        .to(dialog, { '--backdrop-progress': 1, duration: openingDuration, ease: 'power2.inOut' }, 0);
    };
    trigger.addEventListener('click', open);
    dialog.querySelector('.feature-close')?.addEventListener('click', close);
    dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) close();
    });
    dialog.addEventListener('close', () => {
      timeline?.kill(); timeline = undefined;
      closing = false; opening = false;
      delete dialog.dataset.transition;
      delete trigger.dataset.cardOpen;
      delete card.dataset.cardOpen;
      gsap.set(dialog, { clearProps: 'position,margin,left,top,right,bottom,width,height,transform,--backdrop-progress' });
      gsap.set(surface, { clearProps: 'transform,borderRadius' });
      gsap.set(content, { clearProps: 'width,height' });
      if (!document.querySelector('dialog.feature-dialog[open]')) {
        delete root.dataset.dialogOpen;
        root.style.removeProperty('--dialog-scrollbar-gap');
      }
      trigger.focus({ preventScroll: true });
    });
    const settle = () => {
      if (!dialog.open) return;
      if (closing) finishClose();
      else {
        timeline?.progress(1); timeline?.kill(); timeline = undefined;
        gsap.set(dialog, { clearProps: 'width,height,transform' });
        gsap.set(content, { clearProps: 'width,height' });
        gsap.set(surface, { rotationY: 180, rotationZ: 0 });
      }
    };
    window.addEventListener('resize', settle, { passive: true });
    reduced.addEventListener('change', settle);
  });
}
