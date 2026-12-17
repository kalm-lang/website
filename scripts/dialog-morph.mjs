export function dialogMorphEffects(id) {
  const rays = Array.from({length: 14}, (_, index) => {
    const halfWidth = (index % 3 === 0 ? 2.6 : 1.8) * Math.PI / 180;
    const x = (Math.cos(halfWidth) * 1000).toFixed(2);
    const y = (Math.sin(halfWidth) * 1000).toFixed(2);
    return `<path d="M 0 0 L ${x} -${y} L ${x} ${y} Z" transform="rotate(${-70 + index * 140 / 13})"/>`;
  }).join('');
  return `<div class="dialog-morph-effects" aria-hidden="true" hidden>
    <div class="dialog-morph-label"></div>
    <div class="dialog-morph-ray-window">
    <svg class="dialog-morph-rays" viewBox="-1000 -1000 2000 2000" focusable="false">
      <defs>
        <radialGradient id="${id}-sunlight-fade" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1000">
          <stop offset="0" stop-color="currentColor"/>
          <stop offset=".12" stop-color="currentColor" stop-opacity=".95"/>
          <stop offset=".35" stop-color="currentColor" stop-opacity=".7"/>
          <stop offset=".74" stop-color="currentColor" stop-opacity=".28"/>
          <stop offset="1" stop-color="currentColor" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <g fill="url(#${id}-sunlight-fade)">${rays}</g>
    </svg>
    </div>
  </div>`;
}

