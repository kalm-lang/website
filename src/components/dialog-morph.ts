import {gsap} from 'gsap';

type MorphElements = {
  dialog: HTMLDialogElement;
  surface: HTMLElement;
  label: HTMLElement;
  rays: SVGSVGElement;
  rayWindow: HTMLElement;
};

/** Geometry and reusable effects for a button that becomes a dialog. */
export class DialogMorph {
  constructor(private readonly elements: MorphElements) {}

  prepare(button: HTMLElement, trigger: DOMRect) {
    const viewport = this.elements.dialog.getBoundingClientRect();
    const card = this.elements.surface.getBoundingClientRect();
    const origin = {x: trigger.left + trigger.width / 2, y: trigger.top + trigger.height / 2};
    const center = {x: card.left + card.width / 2, y: card.top + card.height / 2};
    const radius = Math.hypot(
      Math.max(Math.abs(origin.x - viewport.left), Math.abs(viewport.right - origin.x)),
      Math.max(Math.abs(origin.y - viewport.top), Math.abs(viewport.bottom - origin.y)),
    );
    const angle = Math.atan2(center.y - origin.y, center.x - origin.x) * 180 / Math.PI;
    const buttonStyle = getComputedStyle(button);
    const cardStyle = getComputedStyle(this.elements.surface);
    const surfaceStyle = {
      backgroundColor: cardStyle.backgroundColor,
      borderColor: cardStyle.borderTopColor,
      boxShadow: cardStyle.boxShadow,
    };
    const cornerPair = (value: string) => {
      const [horizontal, vertical = horizontal] = value.split(' ');
      return `${horizontal} ${vertical}`;
    };
    const surfaceCorners = {
      borderTopLeftRadius: cornerPair(cardStyle.borderTopLeftRadius),
      borderTopRightRadius: cornerPair(cardStyle.borderTopRightRadius),
      borderBottomLeftRadius: cornerPair(cardStyle.borderBottomLeftRadius),
      borderBottomRightRadius: cornerPair(cardStyle.borderBottomRightRadius),
    };
    const scaleX = trigger.width / card.width;
    const scaleY = trigger.height / card.height;
    const corner = parseFloat(buttonStyle.borderTopLeftRadius);
    this.elements.label.replaceChildren(...Array.from(button.childNodes, node => node.cloneNode(true)));
    gsap.set(this.elements.label, {
      left: trigger.left - viewport.left, top: trigger.top - viewport.top, width: trigger.width, height: trigger.height,
      font: buttonStyle.font, gap: buttonStyle.gap, padding: buttonStyle.padding, color: buttonStyle.color, opacity: 1,
    });
    const sourceIcon = button.querySelector('.icon');
    const labelIcon = this.elements.label.querySelector('.icon');
    if (sourceIcon && labelIcon) {
      const iconStyle = getComputedStyle(sourceIcon);
      gsap.set(labelIcon, {width: iconStyle.width, height: iconStyle.height});
    }
    const launchCorner = `${corner / scaleX}px ${corner / scaleY}px`;
    // A transparent icon button has no surface to morph from. Give its
    // temporary replica the dialog surface so the gear remains legible.
    const transparentButton = buttonStyle.backgroundColor === 'rgba(0, 0, 0, 0)' ||
      buttonStyle.backgroundColor === 'transparent';
    const launch = {
      x: trigger.left - card.left, y: trigger.top - card.top, scaleX, scaleY,
      borderTopLeftRadius: launchCorner, borderTopRightRadius: launchCorner,
      borderBottomLeftRadius: launchCorner, borderBottomRightRadius: launchCorner,
      backgroundColor: transparentButton ? surfaceStyle.backgroundColor : buttonStyle.backgroundColor,
      borderColor: transparentButton ? surfaceStyle.borderColor : buttonStyle.borderTopColor,
      boxShadow: buttonStyle.boxShadow,
    };
    gsap.set(this.elements.rays, {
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
      this.elements.rayWindow.style.maskImage = `radial-gradient(circle ${shadowRadius}px at ${shadowX}px ${shadowY}px, transparent ${Math.max(0, shadowRadius - feather)}px, #000 ${shadowRadius + feather}px)`;
    };
    const iconOnly = !!sourceIcon && !button.textContent?.trim();
    const labelTravel = {x: center.x - origin.x, y: center.y - origin.y};
    return {launch, surfaceStyle, surfaceCorners, mask, iconOnly, labelTravel};
  }


  opening(timeline: gsap.core.Timeline, reveal: ReturnType<DialogMorph['prepare']>, parts: Element[], choices: Element[], options: {sunbeams?: boolean} = {}) {
    const travel = {duration: .6, ease: 'power3.inOut'};
    const travelStart = .06;
    const lightSweep = {progress: 0};
    if (options.sunbeams !== false) {
      timeline.fromTo(this.elements.rays, {opacity: 0}, {opacity: .14, duration: .24, ease: 'sine.inOut'}, 0)
        .to(this.elements.rays, {opacity: 0, duration: .54, ease: 'power2.inOut'}, .26)
        .to(lightSweep, {progress: 1, ...travel, onUpdate: () => reveal.mask(lightSweep.progress)}, travelStart);
    }
    if (reveal.iconOnly) {
      timeline.to(this.elements.label, {...reveal.labelTravel, ...travel}, travelStart)
        .to(this.elements.label, {opacity: 0, duration: .1, ease: 'power2.in'}, travelStart);
    } else {
      timeline.to(this.elements.label, {opacity: 0, duration: .1, ease: 'power2.in'}, travelStart);
    }
    timeline.to(this.elements.dialog, {'--dialog-backdrop-progress': 1, duration: .55, ease: 'power2.out'}, .1)
      .to(this.elements.surface, {
        x: 0, y: 0, scaleX: 1, scaleY: 1,
        ...reveal.surfaceCorners,
        ...travel,
      }, travelStart)
      .to(this.elements.surface, {...reveal.surfaceStyle, duration: .4, ease: 'power2.inOut'}, .12)
      .fromTo(parts,
        {opacity: 0, y: 6}, {opacity: 1, y: 0, duration: .33, stagger: .02, ease: 'power2.out'}, .4)
      .fromTo(choices,
        {opacity: 0, y: 6}, {opacity: 1, y: 0, duration: .33, stagger: .02, ease: 'power2.out'}, .45)
      .to(this.elements.surface, {'--dialog-edge-light': .6, duration: .22, ease: 'power2.out'}, .3)
      .to(this.elements.surface, {'--dialog-edge-light': 0, duration: .33, ease: 'power2.inOut'}, .52);
  }

  closing(timeline: gsap.core.Timeline, reveal: ReturnType<DialogMorph['prepare']>, parts: Element[]) {
    const travel = {duration: .54, ease: 'power3.inOut'};
    const travelStart = .1;
    const {backgroundColor, borderColor, boxShadow, ...geometry} = reveal.launch;
    if (reveal.iconOnly) {
      gsap.set(this.elements.label, reveal.labelTravel);
      timeline.to(this.elements.label, {x: 0, y: 0, ...travel}, travelStart)
        .to(this.elements.label, {opacity: 1, duration: .1, ease: 'power2.out'}, .54);
    } else {
      timeline.to(this.elements.label, {opacity: 1, duration: .12, ease: 'power2.out'}, .52);
    }
    timeline
      .to(parts,
        {opacity: 0, y: 6, duration: .22, stagger: {each: .015, from: 'end'}, ease: 'power2.in'}, 0)
      .to(this.elements.surface, {...geometry, ...travel}, travelStart)
      .to(this.elements.surface, {backgroundColor, borderColor, boxShadow, duration: .4, ease: 'power2.inOut'}, .24)
      .to(this.elements.surface, {'--dialog-edge-light': .6, duration: .2, ease: 'power2.out'}, .08)
      .to(this.elements.surface, {'--dialog-edge-light': 0, duration: .28, ease: 'power2.inOut'}, .28)
      .to(this.elements.dialog, {'--dialog-backdrop-progress': 0, duration: .54, ease: 'power2.inOut'}, travelStart);
  }
}
