const hero = document.querySelector<HTMLElement>('.figma-hero')!;
const motion = matchMedia('(prefers-reduced-motion: no-preference)');
const portrait = hero.querySelector<HTMLImageElement>('.figma-portrait img')!;
const rail = hero.querySelector<HTMLElement>('.figma-rail')!;
const dialog = hero.querySelector<HTMLDialogElement>('dialog')!;
const video = dialog.querySelector('video')!;

hero.querySelector('[data-reel-open]')!.addEventListener('click', () => {
  dialog.showModal();
  void video.play().catch(() => {});
});
dialog.addEventListener('close', () => video.pause());

const easing = 'cubic-bezier(.22,.61,.31,1)';
const animations: Animation[] = [];
function animate(element: Element, frames: Keyframe[], duration: number, delay = 0) {
  animations.push(element.animate(frames, { duration, delay, easing, fill: 'backwards' }));
}

if (motion.matches) {
  hero.querySelectorAll('[data-opening-line]').forEach((line, index) => {
    animate(line, [{ transform: 'translateY(112%)' }, { transform: 'translateY(0)' }], 1000, index * 110);
  });
  animate(portrait.parentElement!, [
    { transform: 'translateY(40px)', filter: 'blur(8px)', opacity: 0 },
    { transform: 'translateY(0)', filter: 'blur(0)', opacity: 1 },
  ], 1300);
  animate(rail, [{ translate: '0 -30%', opacity: 0 }, { translate: '0 0', opacity: 1 }], 550);
  hero.querySelectorAll('[data-opening-tile]').forEach((tile, index) => {
    animate(tile, [{ translate: '0 14px', opacity: 0 }, { translate: '0 0', opacity: 1 }], 550, 140 + index * 55);
  });
}

let scrollFrame = 0;
function positionPortrait() {
  scrollFrame = 0;
  const offset = motion.matches ? Math.min(scrollY, hero.offsetHeight) * .12 : 0;
  portrait.style.translate = `0 ${offset}px`;
}
addEventListener('scroll', () => {
  if (!scrollFrame) scrollFrame = requestAnimationFrame(positionPortrait);
}, { passive: true });
motion.addEventListener('change', () => {
  if (!motion.matches) animations.forEach(animation => animation.cancel());
  positionPortrait();
});
positionPortrait();

export {};
