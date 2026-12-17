import {applyPreferences} from '../../shared/preferences.mjs';
import {icon} from '../../shared/icons.mjs';
import {gsap} from 'gsap';

const completeKey = 'kalm-setup-complete';

/** A persistent invitation, followed by a focused preference walkthrough. */
class SetupWizard extends HTMLElement {
  private step = 0;
  private busy = false;
  private readonly chosenSettings = new Set<string>();
  private dialog!: HTMLDialogElement;
  private surface!: HTMLElement;
  private sunlight!: HTMLElement;
  private rays!: SVGSVGElement;
  private rayWindow!: HTMLElement;
  private launchLabel!: HTMLElement;
  private returnTarget?: HTMLElement;
  private animation?: gsap.core.Timeline;
  private transition?: 'opening' | 'closing';
  private readonly motion = matchMedia('(prefers-reduced-motion: reduce)');
  private reduced = () => this.motion.matches;

  connectedCallback() {
    try {
      if (localStorage.getItem(completeKey) === 'true') return;
    } catch { /* Setup also works without storage. */ }
    if (document.documentElement.hasAttribute('data-home-intro')) this.dataset.welcome = 'true';
    this.dialog = this.querySelector<HTMLDialogElement>('dialog')!;
    this.surface = this.dialog.querySelector<HTMLElement>('.setup-dialog-surface')!;
    this.sunlight = this.dialog.querySelector<HTMLElement>('.setup-sunlight')!;
    this.rays = this.dialog.querySelector<SVGSVGElement>('.setup-sunlight-rays')!;
    this.rayWindow = this.dialog.querySelector<HTMLElement>('.setup-ray-window')!;
    this.launchLabel = this.dialog.querySelector<HTMLElement>('.setup-launch-label')!;
    const preferences = this.preferences();
    if (preferences.os !== 'auto') applyPreferences({...preferences, os: 'auto'});
    this.renderShells();
    this.sync();
    this.showStep(0, false);
    this.hidden = false;
    delete document.documentElement.dataset.setupPending;
    this.addEventListener('click', this.handleClick);
    this.dialog.addEventListener('cancel', this.handleCancel);
    this.dialog.addEventListener('close', this.handleClosed);
    window.addEventListener('resize', this.settleAnimation, {passive: true});
    window.visualViewport?.addEventListener('resize', this.settleAnimation, {passive: true});
    this.motion.addEventListener('change', this.handleMotionChange);
  }

  disconnectedCallback() {
    this.animation?.kill();
    this.animation = undefined;
    this.transition = undefined;
    this.removeEventListener('click', this.handleClick);
    this.dialog?.removeEventListener('cancel', this.handleCancel);
    this.dialog?.removeEventListener('close', this.handleClosed);
    window.removeEventListener('resize', this.settleAnimation);
    window.visualViewport?.removeEventListener('resize', this.settleAnimation);
    this.motion.removeEventListener('change', this.handleMotionChange);
    if (this.dialog?.open) this.dialog.close();
    if (this.dialog) this.resetPresentation();
    this.unlockPage();
  }

  private preferences() {
    return JSON.parse(document.documentElement.dataset.codePreferences || '{}');
  }

  private readonly handleCancel = (event: Event) => { event.preventDefault(); this.close(); };
  private readonly handleClosed = () => {
    // A queued close event can arrive after the dialog has already reopened.
    if (this.dialog.open) return;
    this.animation?.kill();
    this.animation = undefined;
    this.transition = undefined;
    this.resetPresentation();
    this.setBusy(false);
    this.unlockPage();
    if (this.step === 3) this.dismiss();
    if (this.isConnected) {
      const trigger = this.step === 3
        ? document.querySelector<HTMLElement>('.settings-trigger')
        : this.querySelector<HTMLElement>('[data-setup-open]');
      trigger?.focus({preventScroll: true});
    }
  };

  private readonly settleAnimation = () => {
    const animation = this.animation;
    if (!this.dialog?.open || !animation) return;
    animation.progress(animation.reversed() ? 0 : 1);
    animation.kill();
    if (this.animation === animation) this.animation = undefined;
  };

  private readonly handleMotionChange = () => {
    if (this.reduced()) this.settleAnimation();
  };

  private readonly handleClick = (event: MouseEvent) => {
    if (!(event.target instanceof Element)) return;
    if (event.target.closest('[data-setup-dismiss]')) { this.dismiss(); return; }
    if (event.target.closest('[data-setup-open]')) { this.open(); return; }
    if (event.target.closest('[data-setup-close], [data-setup-finish]')) { this.close(); return; }
    if (event.target === this.dialog) {
      const rect = this.surface.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) this.close();
      return;
    }
    if (this.busy) return;
    const choice = event.target.closest<HTMLButtonElement>('[data-setup-choice]');
    if (choice) {
      applyPreferences({...this.preferences(), [choice.dataset.setupChoice!]: choice.dataset.value!});
      this.chosenSettings.add(choice.dataset.setupChoice!);
      this.sync();
      window.dispatchEvent(new Event('kalm-dialect-change'));
      this.showStep(this.step + 1);
    } else if (event.target.closest('[data-setup-back]')) this.showStep(this.step - 1);
    else if (event.target.closest('[data-setup-next]')) this.showStep(this.step + 1);
  };

  private open() {
    if (this.dialog.open) return;
    this.animation?.kill();
    this.animation = undefined;
    this.resetPresentation();
    this.busy = false;
    this.showStep(this.step, false);
    const button = this.querySelector<HTMLElement>('[data-setup-open]')!;
    const trigger = button.getBoundingClientRect();
    const root = document.documentElement;
    root.style.setProperty('--dialog-scrollbar-gap', `${Math.max(0, innerWidth - root.clientWidth)}px`);
    root.dataset.dialogOpen = '';
    if (!this.reduced()) {
      // Set initial styles before showModal to avoid a fully painted first frame.
      gsap.set(this.dialog, {'--setup-backdrop-progress': 0});
      gsap.set(this.surface, {opacity: 0});
    }
    this.dialog.showModal();
    this.focusHeading();
    if (this.reduced()) return;
    const reveal = this.prepareReveal(button, trigger);
    gsap.set(this.surface, {opacity: 1, transformOrigin: '0 0', ...reveal.launch});
    reveal.mask(0);
    this.sunlight.hidden = false;
    this.transition = 'opening';
    this.setBusy(true);
    const travel = {duration: .6, ease: 'power3.inOut'};
    const travelStart = .06;
    const lightSweep = {progress: 0};
    this.animation = gsap.timeline({
      onReverseComplete: () => this.finishClose(),
      onComplete: () => {
        this.animation = undefined;
        this.transition = undefined;
        this.resetPresentation();
        this.setBusy(false);
        this.focusHeading();
      },
    });
    this.animation
      .fromTo(this.rays, {opacity: 0}, {opacity: .14, duration: .24, ease: 'sine.inOut'}, 0)
      .to(this.rays, {opacity: 0, duration: .54, ease: 'power2.inOut'}, .26)
      .to(this.dialog, {'--setup-backdrop-progress': 1, duration: .55, ease: 'power2.out'}, .1)
      .to(this.launchLabel, {opacity: 0, duration: .1, ease: 'power2.in'}, travelStart)
      .to(this.surface, {
        x: 0, y: 0, scaleX: 1, scaleY: 1,
        borderTopLeftRadius: '12px 12px', borderTopRightRadius: '12px 12px',
        borderBottomLeftRadius: '12px 12px', borderBottomRightRadius: '12px 12px',
        ...travel,
      }, travelStart)
      // Keep the pattern still; only its visible front follows the card.
      .to(lightSweep, {progress: 1, ...travel, onUpdate: () => reveal.mask(lightSweep.progress)}, travelStart)
      .to(this.surface, {...reveal.surfaceStyle, duration: .4, ease: 'power2.inOut'}, .12)
      .fromTo(this.dialog.querySelectorAll('.setup-dialog-header, .setup-dialog-progress, .setup-stage, .setup-dialog-footer'),
        {opacity: 0, y: 6}, {opacity: 1, y: 0, duration: .33, stagger: .02, ease: 'power2.out'}, .4)
      .fromTo(this.dialog.querySelectorAll('[data-setup-step]:not([hidden]) .setup-choice'),
        {opacity: 0, y: 6}, {opacity: 1, y: 0, duration: .33, stagger: .02, ease: 'power2.out'}, .45)
      .to(this.surface, {'--setup-edge-light': .6, duration: .22, ease: 'power2.out'}, .3)
      .to(this.surface, {'--setup-edge-light': 0, duration: .33, ease: 'power2.inOut'}, .52);
  }

  private close() {
    if (!this.dialog.open || this.transition === 'closing') return;
    // The light belongs to the opening reveal. Keep only the button label
    // from that layer while the dialog folds back into its destination.
    this.rayWindow.hidden = true;
    // If the user closes during the reveal, turn it around from its
    // current position without jumping to the expanded dialog.
    if (this.transition === 'opening' && this.animation && !this.reduced()) {
      this.transition = 'closing';
      if (this.animation.progress() === 0) {
        this.animation.kill();
        this.finishClose();
        return;
      }
      this.animation.timeScale(1.25).reverse();
      return;
    }
    this.animation?.kill();
    this.animation = undefined;
    this.transition = 'closing';
    this.setBusy(true);
    if (this.reduced()) { this.finishClose(); return; }

    // On completion, the invitation disappears and preferences live in Settings.
    const button = this.step === 3
      ? document.querySelector<HTMLElement>('.settings-trigger')
      : this.querySelector<HTMLElement>('[data-setup-open]');
    const trigger = button?.getBoundingClientRect();
    if (!button || !trigger?.width || !trigger.height ||
        trigger.bottom <= 0 || trigger.top >= innerHeight) {
      this.animation = gsap.timeline({onComplete: () => this.finishClose()})
        .to(this.surface, {opacity: 0, scale: .985, y: 4, duration: .22, ease: 'power2.inOut'}, 0)
        .to(this.dialog, {'--setup-backdrop-progress': 0, duration: .22, ease: 'power2.inOut'}, 0);
      return;
    }

    const reveal = this.prepareReveal(button, trigger);
    this.returnTarget = button;
    button.dataset.setupReturnTarget = '';
    this.sunlight.hidden = false;
    gsap.set(this.surface, {transformOrigin: '0 0'});
    gsap.set(this.launchLabel, {opacity: 0});

    const travel = {duration: .54, ease: 'power3.inOut'};
    const travelStart = .1;
    const {backgroundColor, borderColor, boxShadow, ...geometry} = reveal.launch;
    this.animation = gsap.timeline({onComplete: () => this.finishClose()})
      .to(this.dialog.querySelectorAll('.setup-dialog-header, .setup-dialog-progress, .setup-stage, .setup-dialog-footer'),
        {opacity: 0, y: 6, duration: .22, stagger: {each: .015, from: 'end'}, ease: 'power2.in'}, 0)
      .to(this.surface, {...geometry, ...travel}, travelStart)
      .to(this.surface, {backgroundColor, borderColor, boxShadow, duration: .4, ease: 'power2.inOut'}, .24)
      .to(this.surface, {'--setup-edge-light': .6, duration: .2, ease: 'power2.out'}, .08)
      .to(this.surface, {'--setup-edge-light': 0, duration: .28, ease: 'power2.inOut'}, .28)
      .to(this.dialog, {'--setup-backdrop-progress': 0, duration: .54, ease: 'power2.inOut'}, travelStart)
      .to(this.launchLabel, {opacity: 1, duration: .12, ease: 'power2.out'}, .52);
  }

  private finishClose() {
    this.animation = undefined;
    this.transition = undefined;
    this.dialog.close();
    this.resetPresentation();
    this.setBusy(false);
    this.unlockPage();
    if (this.step === 3) this.hidden = true;
  }

  private prepareReveal(button: HTMLElement, trigger: DOMRect) {
    const viewport = this.dialog.getBoundingClientRect();
    const card = this.surface.getBoundingClientRect();
    const origin = {x: trigger.left + trigger.width / 2, y: trigger.top + trigger.height / 2};
    const center = {x: card.left + card.width / 2, y: card.top + card.height / 2};
    const radius = Math.hypot(
      Math.max(Math.abs(origin.x - viewport.left), Math.abs(viewport.right - origin.x)),
      Math.max(Math.abs(origin.y - viewport.top), Math.abs(viewport.bottom - origin.y)),
    );
    const angle = Math.atan2(center.y - origin.y, center.x - origin.x) * 180 / Math.PI;
    const buttonStyle = getComputedStyle(button);
    const cardStyle = getComputedStyle(this.surface);
    const surfaceStyle = {
      backgroundColor: cardStyle.backgroundColor,
      borderColor: cardStyle.borderTopColor,
      boxShadow: cardStyle.boxShadow,
    };
    const scaleX = trigger.width / card.width;
    const scaleY = trigger.height / card.height;
    const corner = parseFloat(buttonStyle.borderTopLeftRadius);
    this.launchLabel.replaceChildren(...Array.from(button.childNodes, node => node.cloneNode(true)));
    gsap.set(this.launchLabel, {
      left: trigger.left - viewport.left, top: trigger.top - viewport.top, width: trigger.width, height: trigger.height,
      font: buttonStyle.font, gap: buttonStyle.gap, padding: buttonStyle.padding, color: buttonStyle.color, opacity: 1,
    });
    const sourceIcon = button.querySelector('.icon');
    const labelIcon = this.launchLabel.querySelector('.icon');
    if (sourceIcon && labelIcon) {
      const iconStyle = getComputedStyle(sourceIcon);
      gsap.set(labelIcon, {width: iconStyle.width, height: iconStyle.height});
    }
    const launchCorner = `${corner / scaleX}px ${corner / scaleY}px`;
    const launch = {
      x: trigger.left - card.left, y: trigger.top - card.top, scaleX, scaleY,
      borderTopLeftRadius: launchCorner, borderTopRightRadius: launchCorner,
      borderBottomLeftRadius: launchCorner, borderBottomRightRadius: launchCorner,
      backgroundColor: buttonStyle.backgroundColor, borderColor: buttonStyle.borderTopColor, boxShadow: buttonStyle.boxShadow,
    };
    gsap.set(this.rays, {
      left: origin.x - viewport.left - radius, top: origin.y - viewport.top - radius,
      width: radius * 2, height: radius * 2, rotation: angle, scale: 1, x: 0, y: 0, opacity: 0,
    });
    const dx = center.x - origin.x;
    const dy = center.y - origin.y;
    const distance = Math.hypot(dx, dy);
    const direction = distance > .01 ? {x: dx / distance, y: dy / distance} : {x: 0, y: 1};
    const mask = (progress: number) => {
      const front = {
        x: origin.x - viewport.left + dx * progress,
        y: origin.y - viewport.top + dy * progress,
      };
      const width = trigger.width + (card.width - trigger.width) * progress;
      const height = trigger.height + (card.height - trigger.height) * progress;
      const leadingEdge = (Math.abs(direction.x) * width + Math.abs(direction.y) * height) / 2;
      front.x += direction.x * leadingEdge;
      front.y += direction.y * leadingEdge;
      // Bow the shadow toward the middle of the fan so the outer rays stay longest.
      // Its circle contains the light source and follows the card's leading edge.
      const shadowRadius = (distance * progress + leadingEdge) * .65;
      const shadowX = front.x - direction.x * shadowRadius;
      const shadowY = front.y - direction.y * shadowRadius;
      const feather = Math.max(24, Math.min(width, height) * .12);
      this.rayWindow.style.maskImage = `radial-gradient(circle ${shadowRadius}px at ${shadowX}px ${shadowY}px, transparent ${Math.max(0, shadowRadius - feather)}px, #000 ${shadowRadius + feather}px)`;
    };
    return {launch, surfaceStyle, mask};
  }

  private resetPresentation() {
    if (this.returnTarget) delete this.returnTarget.dataset.setupReturnTarget;
    this.returnTarget = undefined;
    this.sunlight.hidden = true;
    this.rayWindow.hidden = false;
    gsap.killTweensOf(this.dialog.querySelector('.setup-success'));
    gsap.set(this.rays, {clearProps: 'all'});
    this.rayWindow.style.removeProperty('mask-image');
    gsap.set(this.launchLabel, {clearProps: 'all'});
    this.launchLabel.replaceChildren();
    gsap.set(this.surface, {clearProps: 'opacity,visibility,transform,transformOrigin,borderRadius,backgroundColor,borderColor,boxShadow,--setup-edge-light'});
    gsap.set(this.dialog.querySelectorAll('.setup-dialog-header, .setup-dialog-progress, .setup-stage, [data-setup-step] h2, .setup-description, .setup-choice, .setup-success'),
      {clearProps: 'opacity,visibility,transform'});
    // The completed step keeps its footer hidden independently of the reveal.
    gsap.set(this.dialog.querySelector('.setup-dialog-footer'), {clearProps: 'opacity,transform'});
    this.dialog.style.removeProperty('--setup-backdrop-progress');
  }

  private showStep(next: number, animate = true) {
    const step = Math.max(0, Math.min(3, next));
    const direction = step >= this.step ? 1 : -1;
    const stage = this.querySelector<HTMLElement>('.setup-stage')!;
    const apply = () => {
      this.step = step;
      stage.scrollTop = 0;
      this.querySelectorAll<HTMLElement>('[data-setup-step]').forEach(panel => panel.hidden = Number(panel.dataset.setupStep) !== step);
      const panel = this.querySelector<HTMLElement>(`[data-setup-step="${step}"]`)!;
      this.dialog.setAttribute('aria-labelledby', panel.dataset.setupHeading!);
      this.dialog.setAttribute('aria-describedby', panel.dataset.setupDescription!);
      const progress = this.querySelector<HTMLElement>('[role="progressbar"]')!;
      progress.setAttribute('aria-valuenow', String(step));
      progress.setAttribute('aria-valuetext', step === 3 ? 'Setup complete' : `Step ${step + 1} of 3`);
      progress.style.setProperty('--setup-progress', `${step / 3 * 100}%`);
      this.querySelector<HTMLElement>('[data-setup-position]')!.textContent = `Step ${step + 1} of 3`;
      this.setBusy(this.busy);
      const footer = this.querySelector<HTMLElement>('.setup-dialog-footer')!;
      footer.inert = step === 3;
      footer.style.visibility = step === 3 ? 'hidden' : '';
      const nextButton = this.querySelector<HTMLButtonElement>('[data-setup-next]')!;
      nextButton.innerHTML = icon(step === 2 ? 'check' : 'arrow-right');
      nextButton.setAttribute('aria-label', step === 2 ? 'Finish setup' : 'Next step');
      nextButton.title = step === 2 ? 'Finish setup' : 'Next step';
    };
    this.animation?.kill();
    if (!animate || !this.dialog.open || this.reduced()) {
      apply();
      if (animate && this.dialog.open) this.focusHeading();
      return;
    }
    this.setBusy(true);
    this.animation = gsap.timeline({onComplete: () => { this.setBusy(false); this.focusHeading(); }});
    this.animation.to(stage, {autoAlpha: 0, x: -direction * 16, duration: .16, ease: 'power2.in'})
      .add(apply)
      .fromTo(stage, {autoAlpha: 0, x: direction * 20}, {autoAlpha: 1, x: 0, duration: .32, immediateRender: false, ease: 'power3.out', clearProps: 'opacity,visibility,transform'})
      .add(() => {
        if (step === 3) gsap.fromTo(this.querySelector('.setup-success'), {scale: .65, rotation: -20}, {scale: 1, rotation: 0, duration: .65, ease: 'back.out(1.8)', clearProps: 'transform'});
      }, '-=.2');
  }

  private focusHeading() {
    this.querySelector<HTMLElement>(`[data-setup-step="${this.step}"] h2`)?.focus({preventScroll: true});
  }

  private setBusy(value: boolean) {
    this.busy = value;
    this.dialog.querySelectorAll<HTMLButtonElement>('[data-setup-choice], [data-setup-next], [data-setup-back]').forEach(button => {
      button.disabled = value || (button.hasAttribute('data-setup-back') && this.step === 0);
    });
  }

  private renderShells() {
    const shells = document.documentElement.dataset.codeOs === 'windows' ? ['powershell', 'cmd'] : ['bash', 'zsh', 'powershell'];
    const details: Record<string, [string, string, string]> = {
      powershell: ['PowerShell', 'A modern shell with rich scripting tools.', 'Write-Output "Hello"'],
      cmd: ['Command Prompt', 'The classic Windows command shell.', 'echo Hello'],
      bash: ['Bash', 'A familiar shell for terminals and scripts.', 'echo "Hello"'],
      zsh: ['zsh', 'A flexible shell with handy interactive features.', 'echo "Hello"'],
    };
    this.querySelector<HTMLElement>('[data-setup-shell-options]')!.innerHTML = shells.map(shell => {
      const [name, description, example] = details[shell];
      return `<button class="setup-choice" type="button" data-setup-choice="shell" data-value="${shell}" aria-pressed="false"><span class="setup-choice-heading"><strong>${name}</strong>${icon('arrow-right')}</span><span class="setup-choice-description">${description}</span><span class="setup-example"><code>${example}</code></span></button>`;
    }).join('');
  }

  private sync() {
    const preferences = this.preferences();
    this.querySelectorAll<HTMLButtonElement>('[data-setup-choice]').forEach(button => {
      const setting = button.dataset.setupChoice!;
      const effective = setting === 'shell' && preferences.shell === 'auto' ? document.documentElement.dataset.codeShell : preferences[setting];
      button.setAttribute('aria-pressed', String(this.chosenSettings.has(setting) && effective === button.dataset.value));
    });
  }

  private unlockPage() {
    if (document.querySelector('dialog[open]')) return;
    delete document.documentElement.dataset.dialogOpen;
    document.documentElement.style.removeProperty('--dialog-scrollbar-gap');
  }

  private dismiss() {
    try { localStorage.setItem(completeKey, 'true'); } catch { /* Dismiss for this page view. */ }
    this.hidden = true;
    if (this.step === 3 && !this.reduced()) gsap.fromTo('.settings-trigger', {boxShadow: '0 0 0 0px var(--accent)'}, {boxShadow: '0 0 0 14px transparent', duration: 1.1, clearProps: 'boxShadow'});
  }
}

customElements.define('kalm-setup-wizard', SetupWizard);
