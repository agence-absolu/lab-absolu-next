import { lockHomepageScroll } from './homepage-v2-scroll';

// Easter egg : un clic sur le fond du hero ouvre le logo en matières (slogo/) en
// plein écran. L'animation n'est chargée qu'à ce moment-là, puis gardée en pause.
export function mountSlogoEgg(hero) {
  const menu = document.querySelector('#project-menu');
  let dialog;
  let canvas;
  let scene;
  let closing;
  let menuWasOpen = false;

  function build() {
    dialog = document.createElement('dialog');
    dialog.className = 'v2-slogo';
    dialog.tabIndex = -1;
    dialog.setAttribute('aria-label', 'Le logo Absolu en matières');
    dialog.innerHTML = `
      <canvas class="v2-slogo-canvas" role="img" aria-label="Le logo Absolu en lettres molles, qui s'enroulent au survol puis se dénouent"></canvas>
      <button class="v2-slogo-close" type="button">
        <span>Fermer</span>
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="m1 1 10 10M11 1 1 11" /></svg>
      </button>`;
    canvas = dialog.querySelector('canvas');
    dialog.querySelector('button').addEventListener('click', close);
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      close();
    });
    // Fermeture imposée par le navigateur (deuxième Échap) comprise.
    dialog.addEventListener('close', () => {
      scene?.pause();
      canvas.classList.remove('is-ready');
      document.body.style.removeProperty('padding-right');
      lockHomepageScroll(false);
    });
    document.body.append(dialog);
  }

  const fade = (from, to, duration) =>
    dialog.animate({ opacity: [from, to] }, { duration, easing: 'ease-out', fill: 'forwards' }).finished;

  async function open() {
    if (!dialog) build();
    if (dialog.open) return;
    // La barre de défilement disparaît : sa largeur est rendue à la page.
    const scrollbar = innerWidth - document.documentElement.clientWidth;
    if (scrollbar > 0) document.body.style.paddingRight = scrollbar + 'px';
    dialog.showModal();
    // Focus sur la boîte, pas sur « Fermer » : son contour n'apparaît qu'au clavier.
    dialog.focus();
    lockHomepageScroll(true);
    try {
      const [{ mountSlogo }] = await Promise.all([import('./slogo/slogo'), fade(0, 1, 300)]);
      if (!dialog.open || closing) return;
      scene ??= mountSlogo(dialog, canvas);
      await scene.play();
      if (dialog.open && !closing) canvas.classList.add('is-ready');
    } catch (error) {
      // Pas de WebGL ou chargement coupé : on rend la page.
      console.warn('Slogo indisponible', error);
      dialog.close();
    }
  }

  async function close() {
    if (closing || !dialog.open) return;
    closing = true;
    await fade(1, 0, 250);
    closing = false;
    dialog.close();
  }

  hero.addEventListener('pointerdown', () => {
    menuWasOpen = !menu.hidden;
  }, { capture: true });
  hero.addEventListener('click', event => {
    // Ce clic ferme déjà le menu des projets, vise un lien ou termine une sélection.
    if (menuWasOpen || event.target.closest('a, button, .featured, .hero-services')) return;
    if (hero.hasAttribute('data-portal-covered') || !getSelection().isCollapsed) return;
    open();
  });
}
