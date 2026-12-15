import { asset } from './asset';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);
const dialog = document.querySelector<HTMLDialogElement>('dialog')!;
const film = dialog.querySelector('video')!;
const fallback = dialog.querySelector<HTMLElement>('.video-fallback')!;
const preview = document.querySelector<HTMLVideoElement>('.film-preview')!;

for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-reel]')) {
  link.setAttribute('aria-haspopup', 'dialog');
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    preview.pause();
    dialog.showModal();
    film.play().catch(() => { fallback.hidden = false; });
  });
}
dialog.querySelector('button')!.addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
dialog.addEventListener('close', () => film.pause());
film.addEventListener('error', () => { fallback.hidden = false; }, true);

const links = [...document.querySelectorAll<HTMLAnchorElement>('[data-case]')];
const images = [...document.querySelectorAll<HTMLImageElement>('[data-preview]')];
const counter = document.querySelector<HTMLElement>('[data-current]')!;
let selected = 0;
links.forEach((link, index) => {
  function select() {
    if (selected === index) return;
    links[selected].classList.remove('selected');
    images[selected].classList.remove('visible');
    selected = index;
    link.classList.add('selected');
    images[index].classList.add('visible');
    counter.textContent = String(index + 1).padStart(2, '0');
  }
  link.addEventListener('pointerenter', select, { passive: true });
  link.addEventListener('focus', select);
});

const blueprint = document.querySelector<HTMLElement>('.blueprint')!;
for (const details of document.querySelectorAll<HTMLDetailsElement>('[data-service]')) {
  details.addEventListener('toggle', () => {
    if (details.open) blueprint.dataset.stage = details.dataset.service;
  });
}
function openHashService() {
  const target = document.getElementById(location.hash.slice(1));
  if (target instanceof HTMLDetailsElement && target.dataset.service) target.open = true;
}
window.addEventListener('hashchange', openHashService);
openHashService();

function splitTitle(title: HTMLElement) {
  if (title.querySelector('.glyph')) return;
  const label = [...title.childNodes].map(node => node.nodeName === 'BR' ? ' ' : node.textContent).join('');
  title.setAttribute('aria-label', label.replace(/\s+/gu, ' ').trim());
  const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  for (const node of nodes) {
    const parts = document.createDocumentFragment();
    for (const token of node.data.split(/(\s+)/u)) {
      if (!token) continue;
      if (/^\s+$/u.test(token)) {
        parts.append(token);
        continue;
      }
      const word = document.createElement('span');
      word.className = 'word';
      word.setAttribute('aria-hidden', 'true');
      for (const character of Array.from(token)) {
        const glyph = document.createElement('span');
        glyph.className = 'glyph';
        glyph.textContent = character;
        word.append(glyph);
      }
      parts.append(word);
    }
    node.replaceWith(parts);
  }
}

const media = gsap.matchMedia();
media.add('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)', () => {
  const abort = new AbortController();
  const options = { signal: abort.signal, passive: true };
  for (const title of document.querySelectorAll<HTMLElement>('[data-type]')) {
    splitTitle(title);
    const letters = [...title.querySelectorAll<HTMLElement>('.glyph')].map(element => ({
      element,
      rise: gsap.quickTo(element, 'y', { duration: .55, ease: 'power3.out' }),
      lean: gsap.quickTo(element, 'skewY', { duration: .62, ease: 'power3.out' }),
    }));
    let positions: DOMRect[] | null = null;
    window.addEventListener('scroll', () => { positions = null; }, options);
    window.addEventListener('resize', () => { positions = null; }, options);
    title.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch') return;
      positions ??= letters.map(letter => letter.element.getBoundingClientRect());
      letters.forEach(({ rise, lean }, index) => {
        const rect = positions![index];
        const dx = event.clientX - rect.left - rect.width * .5;
        const dy = event.clientY - rect.top - rect.height * .5;
        const weight = Math.max(0, 1 - Math.hypot(dx, dy * .64) / 135) ** 2;
        rise(-15 * weight);
        lean(gsap.utils.clamp(-4, 4, dx * .09 + event.movementX * .16) * weight);
      });
    }, options);
    title.addEventListener('pointerleave', () => {
      positions = null;
      letters.forEach(({ rise, lean }) => { rise(0); lean(0); });
    }, options);
  }
  return () => abort.abort();
});

media.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
  const stage = document.querySelector<HTMLElement>('.opening')!;
  const scene = stage.querySelector('img')!;
  const abort = new AbortController();
  const panX = gsap.quickTo(scene, 'x', { duration: .9, ease: 'power3.out' });
  const panY = gsap.quickTo(scene, 'y', { duration: 1.1, ease: 'power3.out' });
  stage.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse') return;
    const bounds = stage.getBoundingClientRect();
    panX((event.clientX - bounds.left - bounds.width / 2) / bounds.width * 17);
    panY((event.clientY - bounds.top - bounds.height / 2) / bounds.height * 13);
  }, { signal: abort.signal, passive: true });
  stage.addEventListener('pointerleave', () => { panX(0); panY(0); }, { signal: abort.signal });

  const panel = document.querySelector<HTMLElement>('.agency-film')!;
  const phase = { progress: 0 };
  const transform = gsap.quickSetter(panel, 'css');
  let active = false;
  function show() {
    const p = phase.progress;
    transform({ x: -panel.offsetWidth * .28 * (1 - p), scale: 1 + .68 * (1 - p) });
    const play = p > .12 && p < .62 && !dialog.open && !document.hidden;
    if (play && !active) {
      if (!preview.src) preview.src = asset('/media/reel-preview.mp4');
      else if (preview.ended) preview.currentTime = 0;
      preview.play().catch(() => {});
    } else if (!play && active) {
      preview.pause();
    }
    active = play;
    preview.style.opacity = play && preview.readyState >= 2
      ? String(Math.min(.54, (p - .12) * 4, (.62 - p) * 4)) : '0';
  }
  gsap.to(phase, {
    progress: 1, ease: 'none', onUpdate: show,
    scrollTrigger: { trigger: '.agency', start: 'top 96%', end: 'top 8%', scrub: .32, onRefresh: show },
  });
  return () => {
    abort.abort();
    preview.pause();
    preview.style.removeProperty('opacity');
    gsap.set(panel, { clearProps: 'transform' });
  };
});

document.fonts.ready.then(() => ScrollTrigger.refresh());
if (import.meta.hot) import.meta.hot.dispose(() => media.revert());

