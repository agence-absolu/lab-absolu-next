// Easter egg : un clic sur le fond du hero remplace le logo à billes par le logo
// en matières (slogo/), à la même place. Le reste du hero (texte, carte, métiers,
// menu) reste par-dessus, la page défile normalement et le cercle blanc de la
// transition le recouvre comme le logo d'origine. L'animation n'est chargée
// qu'au premier clic, et mise en veille hors de vue.
import { logoWidth } from './portal-particle';

// Fin du « u » dans logo-billes.svg (unités du SVG) : le slogo n'a pas de point
// final, il s'aligne sur les lettres seules.
const lettersWidth = 1182.7;
// Mobile (homepage-v2.css) : le logo n'y fait que 67 px de haut, l'amas se
// règle sur sa largeur. Rayon de l'amas, en largeurs du mot.
const mobile = matchMedia('(max-width: 760px)');
const mobileHeap = .55;

export function mountSlogoEgg(hero) {
  const menu = document.querySelector('#project-menu');
  const logo = hero.querySelector('.hero-logo');
  let layer;
  let canvas;
  let button;
  let scene;
  let active = false;
  let visible = true;
  let menuWasOpen = false;

  const covered = () => hero.hasAttribute('data-portal-covered');

  // Lettres du logo (point exclu), dans le repère du hero : le mot en matières s'y pose.
  function frame() {
    const heroBox = hero.getBoundingClientRect();
    const box = logo.getBoundingClientRect();
    const width = box.width * lettersWidth / logoWidth;
    return {
      x: box.left - heroBox.left,
      y: box.top - heroBox.top,
      width,
      height: box.height,
      heap: mobile.matches ? width * mobileHeap : undefined,
    };
  }

  // Grille du fond du hero (logo-billes.css), lue telle que calculée : en vw sur
  // grand écran, en px sur mobile. Calques : points, lignes verticales, horizontales.
  function grid() {
    const style = getComputedStyle(hero);
    const cell = parseFloat(style.backgroundSize);
    const [dots, vertical, horizontal] = style.backgroundPosition.split(',')
      .map(layer => layer.trim().split(/\s+/).map(parseFloat));
    if (!cell || !horizontal) return undefined;
    return { cell, dots, lines: [vertical[0], horizontal[1]] };
  }

  function build() {
    layer = document.createElement('div');
    layer.className = 'v2-slogo';
    layer.innerHTML = `
      <canvas class="v2-slogo-canvas" role="img" aria-label="Le logo Absolu en lettres molles, qui s'enroulent au survol puis se dénouent"></canvas>
      <button class="v2-slogo-close" type="button">
        <span>Fermer</span>
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="m1 1 10 10M11 1 1 11" /></svg>
      </button>`;
    canvas = layer.querySelector('canvas');
    button = layer.querySelector('button');
    button.addEventListener('click', close);
    // Premier enfant : les autres éléments du hero, positionnés après lui, passent devant.
    hero.prepend(layer);
  }

  // Boucle de rendu seulement quand le hero est visible et pas recouvert.
  function sync() {
    if (!scene || !active) return;
    if (visible && !covered()) scene.resume();
    else scene.hold();
  }

  async function open() {
    if (active) return;
    active = true;
    if (!layer) build();
    layer.hidden = false;
    hero.setAttribute('data-slogo', 'loading');
    try {
      const { mountSlogo } = await import('./slogo/slogo');
      if (!active) return;
      scene ??= mountSlogo(hero, canvas, { frame, grid });
      await scene.play();
      if (!active) return;
      // Fondu enchaîné : le mot en matières remplace le logo à billes.
      hero.setAttribute('data-slogo', 'ready');
      sync();
    } catch (error) {
      // Pas de WebGL ou chargement coupé : le logo d'origine reste.
      console.warn('Slogo indisponible', error);
      close();
    }
  }

  function close() {
    if (!active) return;
    active = false;
    // Le focus quitte « Fermer » avant qu'il disparaisse.
    if (layer.contains(document.activeElement)) logo.closest('.hero-copy')?.querySelector('a')?.focus();
    hero.removeAttribute('data-slogo');
    // Après le fondu de sortie (.v2-slogo-canvas, homepage-v2.css).
    setTimeout(() => {
      if (active) return;
      scene?.pause();
      layer.hidden = true;
    }, 300);
  }

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(hero);
  // Cercle blanc : sous lui, rien à dessiner ni à atteindre au clavier.
  new MutationObserver(() => {
    if (button) button.inert = covered();
    sync();
  }).observe(hero, { attributes: true, attributeFilter: ['data-portal-covered'] });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && active && visible && !covered() && menu.hidden) close();
  });
  hero.addEventListener('pointerdown', () => {
    menuWasOpen = !menu.hidden;
  }, { capture: true });
  hero.addEventListener('click', event => {
    // Ce clic ferme déjà le menu des projets, vise un lien ou termine une sélection.
    if (menuWasOpen || event.target.closest('a, button, .featured, .hero-services, .v2-slogo')) return;
    if (covered() || !getSelection().isCollapsed) return;
    open();
  });
}
