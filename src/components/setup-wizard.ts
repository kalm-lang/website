import {applyPreferences} from '../../shared/preferences.mjs';
import {icon} from '../../shared/icons.mjs';
import {gsap} from 'gsap';
import {DialogMorph} from './dialog-morph';

const completeKey = 'kalm-setup-complete';

/** A persistent invitation, followed by a focused preference walkthrough. */
export class SetupWizard extends HTMLElement {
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
  private invitationClosing = false;
  private opener?: HTMLElement;
  private openedFromSettings = false;
  private morph!: DialogMorph;
  private animation?: gsap.core.Timeline;
  private transition?: 'opening' | 'closing';
  private readonly motion = matchMedia('(prefers-reduced-motion: reduce)');
  private reduced = () => this.motion.matches;

  connectedCallback() {
    try {
      if (localStorage.getItem(completeKey) === 'true') this.dataset.dismissed = '';
    } catch { /* Setup also works without storage. */ }
    if (!this.hasAttribute('data-dismissed') && document.documentElement.hasAttribute('data-home-intro')) this.dataset.welcome = 'true';
    this.dialog = this.querySelector<HTMLDialogElement>('dialog')!;
    this.surface = this.dialog.querySelector<HTMLElement>('.setup-dialog-surface')!;
    this.sunlight = this.dialog.querySelector<HTMLElement>('.dialog-morph-effects')!;
    this.rays = this.dialog.querySelector<SVGSVGElement>('.dialog-morph-rays')!;
    this.rayWindow = this.dialog.querySelector<HTMLElement>('.dialog-morph-ray-window')!;
    this.launchLabel = this.dialog.querySelector<HTMLElement>('.dialog-morph-label')!;
    this.morph = new DialogMorph({dialog: this.dialog, surface: this.surface, label: this.launchLabel, rays: this.rays, rayWindow: this.rayWindow});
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
      const trigger = this.openedFromSettings || this.step === 3
        ? document.querySelector<HTMLElement>('.settings-trigger')
        : this.opener;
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
    const launch = event.target.closest<HTMLElement>('[data-setup-open]');
    if (launch) { this.openedFromSettings = false; this.open(launch); return; }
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

  openFromSettings(button: HTMLElement) {
    this.openedFromSettings = true;
    this.chosenSettings.clear();
    for (const setting of ['dialect', 'style', 'shell']) this.chosenSettings.add(setting);
    this.renderShells();
    this.sync();
    this.showStep(0, false);
    this.open(button);
  }

  private open(button: HTMLElement) {
    if (this.dialog.open) return;
    this.animation?.kill();
    this.animation = undefined;
    this.resetPresentation();
    this.busy = false;
    this.showStep(this.step, false);
    this.opener = button;
    const trigger = button.getBoundingClientRect();
    const root = document.documentElement;
    root.style.setProperty('--dialog-scrollbar-gap', `${Math.max(0, innerWidth - root.clientWidth)}px`);
    root.dataset.dialogOpen = '';
    if (!this.reduced()) {
      // Set initial styles before showModal to avoid a fully painted first frame.
      gsap.set(this.dialog, {'--dialog-backdrop-progress': 0});
      gsap.set(this.surface, {opacity: 0});
    }
    this.dialog.showModal();
    this.focusHeading();
    if (this.openedFromSettings) {
      this.returnTarget = button;
      button.dataset.setupReturnTarget = '';
    }
    if (this.reduced()) return;
    const reveal = this.morph.prepare(button, trigger);
    gsap.set(this.surface, {opacity: 1, transformOrigin: '0 0', ...reveal.launch});
    reveal.mask(0);
    this.sunlight.hidden = false;
    this.transition = 'opening';
    this.setBusy(true);
    this.animation = gsap.timeline({
      onReverseComplete: () => this.finishClose(),
      onComplete: () => {
        this.animation = undefined;
        this.transition = undefined;
        this.resetPresentation(this.openedFromSettings);
        this.setBusy(false);
        this.focusHeading();
      },
    });
    this.morph.opening(this.animation, reveal,
      [...this.dialog.querySelectorAll('.setup-dialog-header, .setup-dialog-progress, .setup-stage, .setup-dialog-footer')],
      [...this.dialog.querySelectorAll('[data-setup-step]:not([hidden]) .setup-choice')]);
  }

  private close() {
    if (!this.dialog.open || this.transition === 'closing') return;
    if (this.transition !== 'opening' && this.animation?.isActive()) {
      this.animation.progress(1);
    }
    gsap.killTweensOf(this.dialog.querySelector('.setup-success'));
    gsap.set(this.dialog.querySelector('.setup-success'), {clearProps: 'transform'});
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
    const button = this.step === 3 || this.openedFromSettings
      ? document.querySelector<HTMLElement>('.settings-trigger')
      : this.querySelector<HTMLElement>('[data-setup-open]');
    const trigger = button?.getBoundingClientRect();
    if (!button || !trigger?.width || !trigger.height ||
        trigger.bottom <= 0 || trigger.top >= innerHeight) {
      this.animation = gsap.timeline({onComplete: () => this.finishClose()})
        .to(this.surface, {opacity: 0, scale: .985, y: 4, duration: .22, ease: 'power2.inOut'}, 0)
        .to(this.dialog, {'--dialog-backdrop-progress': 0, duration: .22, ease: 'power2.inOut'}, 0);
      return;
    }

    const reveal = this.morph.prepare(button, trigger);
    this.returnTarget = button;
    button.dataset.setupReturnTarget = '';
    this.sunlight.hidden = false;
    gsap.set(this.surface, {transformOrigin: '0 0'});
    gsap.set(this.launchLabel, {opacity: 0});

    this.animation = gsap.timeline({onComplete: () => this.finishClose()});
    this.morph.closing(this.animation, reveal,
      [...this.dialog.querySelectorAll('.setup-dialog-header, .setup-dialog-progress, .setup-stage, .setup-dialog-footer')]);
    if (this.step === 3 && !this.hasAttribute('data-dismissed')) {
      const invitation = this.querySelector<HTMLElement>('.setup-wizard-inner')!;
      this.invitationClosing = true;
      gsap.set(this, {height: this.getBoundingClientRect().height});
      this.animation.to(invitation, {opacity: 0, y: -4, duration: .18, ease: 'power2.in'}, 0)
        .to(this, {height: 0, duration: .4, ease: 'power2.inOut'}, .12);
    }
  }

  private finishClose() {
    this.animation = undefined;
    this.transition = undefined;
    if (this.step === 3) this.dismiss();
    this.dialog.close();
    this.resetPresentation();
    this.setBusy(false);
    this.unlockPage();
  }

  private resetPresentation(keepReturnTarget = false) {
    if (!keepReturnTarget) {
      if (this.returnTarget) delete this.returnTarget.dataset.setupReturnTarget;
      this.returnTarget = undefined;
    }
    this.sunlight.hidden = true;
    this.rayWindow.hidden = false;
    gsap.killTweensOf(this.dialog.querySelector('.setup-success'));
    gsap.set(this.rays, {clearProps: 'all'});
    this.rayWindow.style.removeProperty('mask-image');
    gsap.set(this.launchLabel, {clearProps: 'all'});
    this.launchLabel.replaceChildren();
    gsap.set(this.surface, {clearProps: 'opacity,visibility,transform,transformOrigin,borderRadius,backgroundColor,borderColor,boxShadow,--dialog-edge-light'});
    gsap.set(this.dialog.querySelectorAll('.setup-dialog-header, .setup-dialog-progress, .setup-stage, [data-setup-step] h2, .setup-description, .setup-choice, .setup-success'),
      {clearProps: 'opacity,visibility,transform'});
    // The completed step keeps its footer hidden independently of the reveal.
    gsap.set(this.dialog.querySelector('.setup-dialog-footer'), {clearProps: 'opacity,transform'});
    this.dialog.style.removeProperty('--dialog-backdrop-progress');
    if (this.invitationClosing) {
      gsap.set(this, {clearProps: 'height'});
      gsap.set(this.querySelector('.setup-wizard-inner'), {clearProps: 'opacity,transform'});
      this.invitationClosing = false;
    }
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
    this.dataset.dismissed = '';
  }
}

customElements.define('kalm-setup-wizard', SetupWizard);
