import { gsap } from 'gsap';
import { mountFooterPortal } from './homepage-v2-footer';
const page = document.querySelector('.homepage-v2');
const hero = page.querySelector('.hero');
const footer = page.querySelector('.footer');
const rail = page.querySelector('.rail');
const viewport = page.querySelector('.band-viewport');
const motion = gsap.matchMedia();

let updateQueued = false;
function updateRail() {
  const edge = rail.getBoundingClientRect();
  const middle = (edge.top + edge.bottom) / 2;
  const atBottom = window.scrollY + innerHeight >= document.documentElement.scrollHeight - 3;
  const coversRailCenter = section => {
    const bounds = section.getBoundingClientRect();
    return bounds.top <= middle && bounds.bottom > middle;
  };
  const footerDark = atBottom || (footer.closest('.v2-footer-frame')
    ? footer.hasAttribute('data-rail-dark') : coversRailCenter(footer));
  const heroDark = !hero.hasAttribute('data-portal-covered') && coversRailCenter(hero);
  page.dataset.railTheme = footerDark || heroDark ? 'light-ink' : 'paper';
  page.toggleAttribute('data-in-footer', atBottom || (footer.closest('.v2-footer-frame')
    ? footer.hasAttribute('data-revealed') : coversRailCenter(footer)));
  updateQueued = false;
}
function queueRail() {
  if (updateQueued) return;
  updateQueued = true;
  requestAnimationFrame(updateRail);
}
window.addEventListener('scroll', queueRail, { passive: true });
window.addEventListener('resize', queueRail);
const backdrop = new MutationObserver(queueRail);
backdrop.observe(hero, { attributes: true, attributeFilter: ['data-portal-covered'] });
backdrop.observe(footer, { attributes: true, attributeFilter: ['data-rail-dark', 'data-revealed'] });
updateRail();

motion.add('(prefers-reduced-motion: no-preference)', () => {
  const visibility = new IntersectionObserver(([entry]) => {
    viewport.classList.toggle('is-looping', entry.isIntersecting || viewport.classList.contains('is-looping'));
    viewport.toggleAttribute('data-offscreen', !entry.isIntersecting);
  });
  visibility.observe(viewport);
  return () => {
    visibility.disconnect();
    viewport.classList.remove('is-looping');
  };
});

motion.add('(min-height: 600px) and (prefers-reduced-motion: no-preference)', () => mountFooterPortal(page));

motion.add('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)', () => {
  const events = new AbortController();
  const { signal } = events;
  const nudge = (event, box, extent) => ({
    x: extent * gsap.utils.clamp(-.5, .5, (event.clientX - box.left) / box.width - .5),
    y: extent * gsap.utils.clamp(-.5, .5, (event.clientY - box.top) / box.height - .5),
  });
  const targets = [...page.querySelectorAll('.v2-cta, .contact-footer-link, .contact-footer-portrait')];
  for (const link of targets) {
    link.addEventListener('pointermove', event => {
      if (event.pointerType !== 'mouse') return;
      const { x, y } = nudge(event, link.getBoundingClientRect(), 10);
      link.style.setProperty('--cta-x', x + 'px');
      link.style.setProperty('--cta-y', y + 'px');
    }, { signal });
    link.addEventListener('pointerleave', () => clearNudge(link), { signal });
  }
  function clearNudge(link) {
    link.style.removeProperty('--cta-x');
    link.style.removeProperty('--cta-y');
  }
  return () => {
    events.abort();
    targets.forEach(clearNudge);
  };
});
