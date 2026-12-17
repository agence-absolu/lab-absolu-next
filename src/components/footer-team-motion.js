import { mountParticleLogo } from './particle-logo';

const footer = document.querySelector('.contact-footer-v2');
const mark = footer.querySelector('.contact-footer-mark');
const portrait = footer.querySelector('.contact-footer-portrait');
const stage = portrait.querySelector('.contact-footer-portrait-stage');
const team = JSON.parse(portrait.dataset.team);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let intersecting = false;
let logoMounted = false;
let timer;
let index = 0;
let queued;
let run = 0;

function footerIsVisible() {
  const animated = footer.closest('.v2-footer-frame');
  return intersecting && !document.hidden && (!animated || footer.hasAttribute('data-revealed'));
}

async function loadNextPortrait() {
  const nextIndex = (index + 1) % team.length;
  const person = team[nextIndex];
  const image = new Image();
  image.src = person.src;
  image.alt = '';
  image.style.setProperty('--portrait-top', person.top + '%');
  image.style.setProperty('--portrait-height', person.height + '%');
  image.style.setProperty('--portrait-shift', person.shift + '%');
  image.style.setProperty('--portrait-ratio', person.ratio);
  try {
    await image.decode();
    return { image, index: nextIndex };
  } catch {
    return null;
  }
}

function sync() {
  // Le logo se découvre avec l'ouverture du cercle : ses billes sont prêtes avant.
  if (intersecting && !logoMounted && !reducedMotion.matches) {
    mountParticleLogo(mark, { stage: footer, falls: true });
    logoMounted = true;
  }
  if (!footerIsVisible() || reducedMotion.matches) {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
      run += 1;
    }
    return;
  }
  if (timer !== undefined) return;
  queued ??= loadNextPortrait();
  const currentRun = ++run;
  timer = setTimeout(async () => {
    const next = await queued;
    if (currentRun !== run) return;
    queued = undefined;
    timer = undefined;
    if (reducedMotion.matches || !footerIsVisible()) return;
    if (next) {
      stage.replaceChildren(next.image);
      stage.style.setProperty("--portrait-bg", team[next.index].color);
      index = next.index;
    }
    sync();
  }, team[index].name === "Neo" ? 600 : 200);
}

new IntersectionObserver(([entry]) => {
  intersecting = entry.isIntersecting;
  sync();
}, { threshold: .22 }).observe(footer);
new MutationObserver(sync).observe(footer, { attributes: true, attributeFilter: ['data-revealed'] });
document.addEventListener('visibilitychange', sync);
reducedMotion.addEventListener('change', sync);
