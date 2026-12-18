import {selectSources} from '../../shared/source-selection.mjs';
import {gsap} from 'gsap';
import {codeStyle, dialect} from './dialect-toggle';
import {icon} from '../../shared/icons.mjs';

type Policy = {
  presentation?: 'adaptive' | 'showcase';
  locks?: Record<string, boolean>;
  scriptUnavailable?: string;
  primary?: string;
};
const dialogResizes = new WeakMap<HTMLDialogElement, () => void>();

// A critically damped spring settles without overshooting the layout bounds.
function splitEase(progress: number) {
  const settle = (time: number) => 1 - (1 + time) * Math.exp(-time);
  return settle(progress * 6) / settle(6);
}

export function finishComparisonResize(dialog: HTMLDialogElement) {
  dialogResizes.get(dialog)?.();
}

class CodeCompare extends HTMLElement {
  private java = false;
  private sideBySide = false;
  private panels: HTMLElement[] = [];
  private policy: Policy = {};
  private timeline?: gsap.core.Timeline;
  private observer?: ResizeObserver;
  private ready = false;
  private readonly reset = () => {
    this.java = false;
    this.sideBySide = false;
    this.sync(false);
  };
  private readonly preferences = () => this.sync(false);
  private readonly resize = () => {
    const dialog = this.closest<HTMLDialogElement>('.feature-dialog');
    if (dialog) finishComparisonResize(dialog);
    this.sync(false);
  };
  private desiredPanels() {
    const root = document.documentElement;
    return selectSources(
      this.panels.map((p) => p.dataset),
      this.policy,
      {
        dialect: dialect(),
        style: codeStyle(),
        os: root.dataset.codeOs,
        shell: root.dataset.codeShell,
      },
      this.java,
      this.sideBySide,
    ).map((index: number) => this.panels[index]);
  }
  private sync(animate: boolean, toggle = false) {
    if (!this.ready) return;
    const stage = this.querySelector<HTMLElement>(':scope > .comparison-panes')!;
    // Finish an interrupted transition before measuring the next layout.
    this.timeline?.progress(1);
    this.timeline?.kill();
    const beforeHeight = stage.getBoundingClientRect().height;
    const beforeWidth = this.getBoundingClientRect().width;
    gsap.set(stage, { clearProps: 'opacity,transform,height,overflow' });
    const home = this.hasAttribute('data-home');
    const modal = !!this.closest('dialog');
    const dialog = this.closest<HTMLDialogElement>('.feature-dialog');
    const showcase = this.policy.presentation === 'showcase';
    const next = this.desiredPanels();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const apply = () => {
      const focused = document.activeElement;
      this.panels.forEach((panel) => {
        const visible = next.includes(panel);
        panel.hidden = !visible;
        if (home) {
          panel.dataset.visible = String(visible);
          panel.inert = !visible;
          panel.setAttribute('aria-hidden', String(!visible));
        }
        panel.setAttribute('role', this.sideBySide || home || showcase ? 'region' : 'tabpanel');
      });
      this.dataset.layout = this.sideBySide || (showcase && next.length > 1) ? 'split' : 'inline';
      const availableWidth = Math.min(1312, innerWidth - this.getBoundingClientRect().left - 40);
      const normalWidth = this.parentElement!.getBoundingClientRect().width;
      // A dialog owns its width. Page comparisons may extend beyond the prose column.
      const expand = this.sideBySide && !home && !modal;
      const width = expand ? Math.max(normalWidth, availableWidth) : normalWidth;
      this.style.width = expand ? width + 'px' : '';
      const splitWidth = modal
        ? Math.min(1152, window.innerWidth - 32) - 64
        : !home ? Math.max(normalWidth, availableWidth) : normalWidth;
      const minimumWidth = modal ? 36 : 57;
      const stacked = splitWidth < minimumWidth * parseFloat(getComputedStyle(document.documentElement).fontSize);
      this.dataset.stacked = String(stacked);
      const explanation = this.querySelector<HTMLElement>('.script-unavailable');
      if (explanation)
        explanation.hidden =
          dialect() !== 'kalms' || !next.some((p) => p.dataset.language === 'kalm');
      const active =
        this.panels.find(
          (p) =>
            p.dataset.language === dialect() &&
            (!p.dataset.style || p.dataset.style === codeStyle()),
        ) || this.panels.find((p) => p.dataset.language === 'kalm') ||
        this.panels.find((p) => p.dataset.language === 'kalms');
      this.querySelectorAll<HTMLButtonElement>('[data-comparison-language]').forEach((button) => {
        const java = button.dataset.comparisonLanguage === 'java';
        button.textContent = java
          ? 'Java'
          : active?.dataset.language === 'kalms'
            ? 'Kalm Script'
            : 'Kalm';
        button.setAttribute('aria-selected', String(this.java === java));
        button.tabIndex = this.java === java ? 0 : -1;
        const panel = java ? this.panels.find((p) => p.dataset.language === 'java') : active;
        if (panel) {
          button.setAttribute('aria-controls', panel.id);
          panel.setAttribute('aria-labelledby', button.id);
        }
      });
      const tabs = this.querySelector<HTMLElement>('[role="tablist"]');
      if (tabs) tabs.hidden = this.sideBySide;
      const summary = this.querySelector<HTMLElement>('.comparison-summary');
      if (summary) {
        summary.hidden = !this.sideBySide;
        summary.textContent =
          (active?.dataset.language === 'kalms' ? 'Kalm Script' : 'Kalm') + ' / Java';
      }
      const layoutButton = this.querySelector<HTMLButtonElement>('[data-comparison-layout]');
      if (layoutButton) {
        const iconName = stacked ? 'rows-2' : 'columns-2';
        if (!layoutButton.querySelector('.icon-' + iconName))
          layoutButton.innerHTML = icon(iconName);
        layoutButton.setAttribute('aria-pressed', String(this.sideBySide));
      }
      this.dispatchEvent(new Event('kalm-source-change', { bubbles: true }));
      if (focused instanceof HTMLInputElement && focused.hasAttribute('data-greeting-name'))
        focused.focus({ preventScroll: true });
    };
    if (toggle && !reduced && !dialog?.hasAttribute('data-transition')) {
      if (dialog) finishComparisonResize(dialog);
      const opening = this.sideBySide;
      const frame = dialog ?? this;
      const from = frame.getBoundingClientRect();
      const previous = this.panels.filter(panel => !panel.hidden);
      const single = opening ? previous : next;
      const pair = opening ? next : previous;
      const moving = pair.find(panel => !single.includes(panel));
      const stacked = this.dataset.stacked === 'true';
      const dimension = stacked ? 'height' : 'width';
      const measurePane = () => moving?.getBoundingClientRect()[dimension] ?? 0;
      const oldSize = measurePane();
      const oldGap = getComputedStyle(stage).gap;
      apply();
      if (!moving || pair.length !== 2 || single.length !== 1) return;
      const to = frame.getBoundingClientRect();
      const targetWidth = frame.style.width;
      const height = stage.getBoundingClientRect().height;
      const size = opening ? measurePane() : oldSize;
      const gap = opening ? getComputedStyle(stage).gap : oldGap;
      // Keep the outgoing pane in the layout until the divider closes.
      moving.hidden = false;
      moving.inert = true;
      moving.dataset.sliding = '';
      stage.dataset.splitMotion = stacked ? 'vertical' : 'horizontal';
      if (dialog) dialog.dataset.resizing = '';
      gsap.set(frame, { width: from.width, ...(dialog && { height: from.height }) });
      gsap.set(stage, { height: beforeHeight, gap: opening ? '0px' : gap });
      gsap.set(moving, { flexBasis: opening ? '0px' : size + 'px' });
      const cleanup = () => {
        animation.kill();
        frame.style.width = targetWidth;
        if (dialog) {
          dialog.style.height = '';
          delete dialog.dataset.resizing;
          dialogResizes.delete(dialog);
        }
        moving.hidden = !opening;
        moving.inert = false;
        delete moving.dataset.sliding;
        delete stage.dataset.splitMotion;
        gsap.set(stage, { clearProps: 'height,gap' });
        gsap.set(moving, { clearProps: 'flexBasis' });
        this.timeline = undefined;
      };
      // Keep the divider at the same fraction of its travel as the outer edges.
      const animation = gsap.timeline({
        defaults: { duration: 0.28, ease: splitEase, autoRound: false },
        onComplete: cleanup,
      });
      this.timeline = animation;
      if (dialog) dialogResizes.set(dialog, cleanup);
      animation
        .to(frame, { width: to.width, ...(dialog && { height: to.height }) }, 0)
        .to(stage, { height, gap: opening ? gap : '0px' }, 0)
        .to(moving, { flexBasis: opening ? size + 'px' : '0px' }, 0);
      return;
    }
    const content = dialog?.querySelector<HTMLElement>('.card-turn-content');
    if (animate && dialog?.open && content && !dialog.hasAttribute('data-transition')) {
      const from = dialog.getBoundingClientRect();
      finishComparisonResize(dialog);
      apply();
      const to = dialog.getBoundingClientRect();
      if (reduced || (Math.abs(from.width - to.width) < 0.5 && Math.abs(from.height - to.height) < 0.5)) return;

      // Explicit endpoints keep reflow inside the card from changing its trajectory.
      dialog.dataset.resizing = '';
      gsap.set(dialog, { width: from.width, height: from.height });
      const cleanup = () => {
        animation.kill();
        gsap.set(dialog, { clearProps: 'width,height' });
        gsap.set(stage, { clearProps: 'opacity,transform' });
        delete dialog.dataset.resizing;
        dialogResizes.delete(dialog);
      };
      const animation = gsap.timeline({ onComplete: cleanup })
        .to(dialog, { width: to.width, height: to.height, duration: 0.28, ease: 'sine.inOut' }, 0)
        .fromTo(stage, { y: 3 }, { y: 0, duration: 0.28, ease: 'back.out(1.15)' }, 0);
      dialogResizes.set(dialog, cleanup);
      return;
    }
    if (!animate || reduced || dialog?.hasAttribute('data-transition')) {
      gsap.set(stage, { clearProps: 'opacity,transform,height,overflow' });
      apply();
      if (!this.sideBySide || modal) this.style.width = '';
      return;
    }
    this.timeline = gsap.timeline();
    this.timeline.to(stage, { opacity: 0.25, y: -2, duration: 0.1, ease: 'power1.in' }).add(() => {
      gsap.set(stage, { clearProps: 'height,overflow' });
      apply();
      const height = stage.getBoundingClientRect().height;
      const width = this.getBoundingClientRect().width;
      gsap.set(stage, { height: beforeHeight, overflow: 'hidden', y: 2 });
      const start = this.timeline!.duration();
      if (!modal && Math.abs(width - beforeWidth) > 1) {
        gsap.set(this, { width: beforeWidth });
        this.timeline!.to(this, {
          width, duration: 0.16, ease: 'power2.out',
          onComplete: () => { if (!this.sideBySide) this.style.width = ''; },
        }, start);
      }
      this.timeline!.to(
        stage,
        {
          height,
          opacity: 1,
          y: 0,
          duration: 0.24,
          ease: 'power2.out',
          onComplete: () => {
            gsap.set(stage, { clearProps: 'opacity,transform,height,overflow' });
          },
        },
        start,
      );
    });
  }
  connectedCallback() {
    this.panels = [...this.querySelectorAll<HTMLElement>(':scope > .comparison-panes > section')];
    this.policy = JSON.parse(this.dataset.policy || '{}');
    if (
      !this.hasAttribute('data-home') &&
      this.policy.presentation !== 'showcase' &&
      this.panels.some((p) => p.dataset.language === 'java') &&
      this.panels.some((p) => ['kalm', 'kalms'].includes(p.dataset.language || ''))
    ) {
      this.querySelector('.comparison-controls')!.innerHTML =
        '<div class="source-tab-bar" role="tablist" aria-label="Compare languages"><button type="button" role="tab" id="' +
        this.id +
        '-kalm-tab" data-comparison-language="kalm">Kalm</button><button type="button" role="tab" id="' +
        this.id +
        '-java-tab" data-comparison-language="java">Java</button></div><span class="comparison-summary" hidden></span><button type="button" class="comparison-layout" data-comparison-layout aria-label="Compare side by side" title="Compare side by side" aria-pressed="false">' +
        icon('columns-2') +
        '</button>';
      this.querySelectorAll<HTMLButtonElement>('[data-comparison-language]').forEach((button) => {
        button.onclick = () => {
          this.java = button.dataset.comparisonLanguage === 'java';
          this.sync(true);
        };
        button.onkeydown = (event) => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          this.java = event.key === 'End' || (event.key !== 'Home' && !this.java);
          this.sync(true);
          this.querySelector<HTMLButtonElement>(
            '[data-comparison-language="' + (this.java ? 'java' : 'kalm') + '"]',
          )?.focus({ preventScroll: true });
        };
      });
      this.querySelector<HTMLButtonElement>('[data-comparison-layout]')!.onclick = () => {
        this.sideBySide = !this.sideBySide;
        this.sync(true, true);
      };
    }
    this.ready = true;
    this.dataset.ready = '';
    this.sync(false);
    window.addEventListener('kalm-dialect-change', this.preferences);
    window.addEventListener('pageshow', this.reset);
    window.addEventListener('resize', this.resize);
    this.observer = new ResizeObserver(() => {
      const dialog = this.closest<HTMLDialogElement>('.feature-dialog');
      if (!this.querySelector('[data-split-motion]') && !this.timeline?.isActive() &&
          !dialog?.hasAttribute('data-resizing')) this.sync(false);
    });
    this.observer.observe(this.parentElement!);
  }
  disconnectedCallback() {
    this.timeline?.kill();
    this.observer?.disconnect();
    window.removeEventListener('kalm-dialect-change', this.preferences);
    window.removeEventListener('pageshow', this.reset);
    window.removeEventListener('resize', this.resize);
  }
}
customElements.define('kalm-code-compare', CodeCompare);
