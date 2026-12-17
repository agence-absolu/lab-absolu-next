import { gsap } from 'gsap';

const CARDS = '.featured .featured-card, .v2-camera-project .project-handoff, .v2-camera-project .case-target .figma-case';
// x, y : amplitude totale en pixels (négative : la carte fuit le curseur).
// tilt : rotation en degrés par pixel de décalage horizontal.
// stiffness : raideur du ressort, plus elle est haute, plus la carte est vive.
const FOLLOW = { x: 14, y: 14, tilt: 0, stiffness: 8 };
// Une façon de bouger par carte empilée, dans l'ordre d'arrivée. Le hero et
// « Les Arcs » suivent simplement le curseur.
const STACK = [
  { x: -14, y: -10, tilt: 0, stiffness: 6 },
  { x: 18, y: 4, tilt: .04, stiffness: 7 },
  { x: 6, y: 16, tilt: -.1, stiffness: 9 },
];
// Part du mouvement donnée aux cartes de la pile qui ne sont pas sous le curseur.
const COMPANION = .6;
// Délai sans mouvement ni défilement au-delà duquel la carte se recale.
const REST = 150;

// Toutes les cartes visibles de la pile réagissent ensemble, chacune à sa façon.
// Les cartes suivent la souris tant qu'elle bouge et reviennent à leur place dès
// qu'elle s'arrête, qu'elle sort ou que la page défile. Le ressort est amorti :
// la vitesse reste continue, même quand la cible change en plein mouvement.
export function mountCardDrift(page) {
  const states = new Map();
  const stacked = [...page.querySelectorAll('.case-target .figma-case')];
  const styleOf = card => STACK[stacked.indexOf(card) % STACK.length] ?? FOLLOW;
  const events = new AbortController();
  const { signal } = events;
  let idle;
  let scrolledAt = -Infinity;
  let running = false;

  function settle() {
    for (const state of states.values()) state.targetX = state.targetY = 0;
  }

  // Les cartes encore en route sont inertes : elles ne reçoivent pas le curseur,
  // d'où la recherche par position plutôt que par event.target.
  function pileUnder(event) {
    const scene = page.querySelector('.v2-camera-project');
    if (!scene || scene.inert || event.target.closest?.('.rail, .project-menu')) return null;
    const cards = [scene.querySelector('.project-handoff'), ...stacked].filter(card => {
      const { top, bottom } = card.getBoundingClientRect();
      return bottom > 0 && top < innerHeight && getComputedStyle(card).visibility === 'visible';
    });
    const hovered = cards.findLast(card => {
      const { left, right, top, bottom } = card.getBoundingClientRect();
      return event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom;
    });
    return hovered && { cards, hovered, box: scene.querySelector('.handoff-track').getBoundingClientRect() };
  }

  function aim(card, event, box, weight) {
    const state = states.get(card) ?? { atX: 0, atY: 0, speedX: 0, speedY: 0, style: styleOf(card) };
    const ratio = (pointer, start, size) => gsap.utils.clamp(-.5, .5, (pointer - start) / size - .5);
    state.targetX = ratio(event.clientX, box.left, box.width) * state.style.x * weight;
    state.targetY = ratio(event.clientY, box.top, box.height) * state.style.y * weight;
    states.set(card, state);
  }

  function tick(time, delta) {
    const step = Math.min(delta, 34) / 1000;
    for (const [card, state] of states) {
      const { stiffness, tilt } = state.style;
      const decay = Math.exp(-stiffness * step);
      for (const axis of ['X', 'Y']) {
        const gap = state['at' + axis] - state['target' + axis];
        const push = (state['speed' + axis] + stiffness * gap) * step;
        state['at' + axis] = state['target' + axis] + (gap + push) * decay;
        state['speed' + axis] = (state['speed' + axis] - stiffness * push) * decay;
      }
      const resting = !state.targetX && !state.targetY
        && Math.hypot(state.atX, state.atY) < .02 && Math.hypot(state.speedX, state.speedY) < .5;
      if (resting) {
        clear(card);
        states.delete(card);
        continue;
      }
      card.style.setProperty('--drift-x', state.atX.toFixed(3) + 'px');
      card.style.setProperty('--drift-y', state.atY.toFixed(3) + 'px');
      if (tilt) card.style.setProperty('--drift-tilt', (state.atX * tilt).toFixed(4) + 'deg');
    }
    if (!states.size) {
      gsap.ticker.remove(tick);
      running = false;
    }
  }

  function clear(card) {
    card.style.removeProperty('--drift-x');
    card.style.removeProperty('--drift-y');
    card.style.removeProperty('--drift-tilt');
  }

  function follow(event) {
    clearTimeout(idle);
    if (event.pointerType !== 'mouse' || performance.now() - scrolledAt < REST) {
      settle();
      return;
    }
    settle();
    const feature = event.target.closest?.('.featured .featured-card');
    const pile = feature ? null : pileUnder(event);
    if (feature) aim(feature, event, feature.closest('.featured').getBoundingClientRect(), 1);
    pile?.cards.forEach(card => aim(card, event, pile.box, card === pile.hovered ? 1 : COMPANION));
    if (!feature && !pile) return;
    if (!running) {
      gsap.ticker.add(tick);
      running = true;
    }
    idle = setTimeout(() => settle(), REST);
  }

  document.addEventListener('pointermove', follow, { passive: true, signal });
  document.documentElement.addEventListener('pointerleave', () => settle(), { signal });
  window.addEventListener('blur', () => settle(), { signal });
  window.addEventListener('scroll', () => {
    scrolledAt = performance.now();
    settle();
  }, { passive: true, signal });

  return () => {
    events.abort();
    clearTimeout(idle);
    gsap.ticker.remove(tick);
    page.querySelectorAll(CARDS).forEach(clear);
    states.clear();
  };
}
