import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { jumpToHomepagePosition } from './homepage-v2-scroll';
import { tallestAccordion } from './tallest-accordion';

export function mountFooterPortal(page) {
  const faq = page.querySelector('.v2-faq');
  const footer = page.querySelector('.contact-footer-v2');
  const mark = footer.querySelector('.contact-footer-mark');
  const panel = faq.querySelector('.skills-panel');
  const questions = [...panel.querySelectorAll('details')];
  const point = faq.querySelector('.v2-faq-point');
  const rail = page.querySelector('.rail');
  const monogram = rail.querySelector('.monogram img');
  const track = document.createElement('div');
  const frame = document.createElement('div');
  const home = document.createComment('Footer d’origine');
  track.className = 'v2-footer-track';
  frame.className = 'v2-footer-frame';
  footer.before(home);
  faq.before(track);
  frame.append(faq, footer);
  track.append(frame);

  const clamp = gsap.utils.clamp(0, 1);
  const ease = gsap.parseEase('power2.inOut');
  // Ouverture du cercle : plus régulière, sans emballement au milieu du trajet.
  const easeOpening = gsap.parseEase('sine.inOut');
  // Part de l'ouverture sur laquelle le logo apparaît en fondu.
  const logoFade = .25;
  const events = new AbortController();
  let portalTravel;
  let geometry;
  let lastAdvance;
  let lastScroll = 0;
  let lastJump = -Infinity;
  const transition = ScrollTrigger.create({
    id: 'absolu-footer-portal',
    trigger: track,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate(trigger) {
      paint(trigger);
      const scroll = trigger.scroll();
      // Un saut (lien « Contact ») n'est pas un défilement rapide.
      if (Math.abs(scroll - lastScroll) > innerHeight / 2) lastJump = performance.now();
      lastScroll = scroll;
      const jumping = performance.now() - lastJump < 250;
      pullLogo({ speed: jumping ? 0 : Math.max(0, trigger.getVelocity()) / 1000 });
    },
    onRefresh(trigger) {
      const height = frame.clientHeight;
      portalTravel = gsap.utils.clamp(640, 1080, height * 1.08);
      measurePortal();
      paint(trigger);
    },
  });

  // Plus on défile vite vers le bas, plus les billes du logo sont attirées vers le
  // bas de la fenêtre (particle-logo.js).
  function pullLogo(detail) {
    mark.dispatchEvent(new CustomEvent('logo-pull', { detail }));
  }

  // Page déjà en bas : la molette ou le doigt continuent d'attirer les billes.
  const atEnd = () => transition.scroll() >= transition.end - 40;
  window.addEventListener('wheel', event => {
    if (event.ctrlKey || event.deltaY <= 0 || !atEnd() || event.target.closest('.project-menu')) return;
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1);
    pullLogo({ push: pixels * .8 });
  }, { passive: true, signal: events.signal });

  let touchY;
  window.addEventListener('touchstart', event => {
    touchY = event.touches[0].clientY;
  }, { passive: true, signal: events.signal });
  window.addEventListener('touchmove', event => {
    const y = event.touches[0].clientY;
    const pixels = touchY - y;
    touchY = y;
    if (pixels > 0 && event.touches.length === 1 && atEnd() && !event.target.closest('.project-menu')) {
      pullLogo({ push: pixels });
    }
  }, { passive: true, signal: events.signal });

  function paint({ progress, start, end }) {
    if (!portalTravel) return;
    const distance = progress * (end - start);
    const advance = clamp((distance / portalTravel - .16) / .84);
    const opened = advance >= 1;
    if (advance === lastAdvance) return;
    lastAdvance = advance;
    const { x, y, dot, maxRadius, railDistance, monogramDistance, logoStart } = geometry;
    const radius = gsap.utils.interpolate(dot, maxRadius + 5, easeOpening(advance));
    footer.style.clipPath = advance > 0 && !opened ? 'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)' : '';
    footer.style.visibility = advance > 0 ? 'visible' : 'hidden';
    footer.style.setProperty('--footer-content-opacity', ease(clamp((advance - .39) / .54)));
    // Le logo apparaît en fondu dès que le cercle atteint le bas de la fenêtre.
    footer.style.setProperty('--footer-mark-opacity', opened ? 1 : ease(clamp((advance - logoStart) / logoFade)));
    footer.inert = advance < .84;
    footer.toggleAttribute('data-revealed', advance >= .84);
    footer.toggleAttribute('data-rail-dark', advance > 0 && (opened || radius >= railDistance));
    footer.toggleAttribute('data-monogram-dark', advance > 0 && (opened || radius >= monogramDistance));
    faq.style.opacity = 1 - ease(clamp((advance - .12) / .63));
    faq.style.visibility = advance < .78 ? '' : 'hidden';
    faq.inert = advance > .2;
  }

  function measurePortal() {
    panel.style.setProperty('--v2-faq-height', '0px');
    panel.style.setProperty('--v2-faq-height', tallestAccordion(panel, questions) + 'px');
    const frameBox = frame.getBoundingClientRect();
    const pointBox = point.getBoundingClientRect();
    const x = pointBox.left + pointBox.width / 2 - frameBox.left;
    const y = pointBox.top + pointBox.height / 2 - frameBox.top;
    const maxRadius = Math.hypot(
      Math.max(Math.abs(x), Math.abs(frameBox.width - x)),
      Math.max(Math.abs(y), Math.abs(frameBox.height - y)),
    );
    // Distance du point au centre d'un élément du menu, fixe dans la fenêtre.
    const distanceTo = box => Math.hypot(
      box.left + box.width / 2 - frameBox.left - x,
      box.top + box.height / 2 - y,
    );
    const dot = pointBox.width / 2;
    // Avancée à laquelle le bord du cercle touche le bas du cadre (collé en haut
    // de la fenêtre, de sa hauteur) : inverse de sine.inOut sur le rayon.
    const reach = clamp((frameBox.height - y - dot) / (maxRadius + 5 - dot));
    geometry = {
      x, y, dot, maxRadius,
      logoStart: Math.acos(1 - 2 * reach) / Math.PI,
      railDistance: distanceTo(rail.getBoundingClientRect()),
      monogramDistance: distanceTo(monogram.getBoundingClientRect()),
    };
    lastAdvance = undefined;
  }

  const resize = new ResizeObserver(() => {
    measurePortal();
    paint(transition);
  });
  resize.observe(panel);

  function goToFooter() {
    if (location.hash === '#contact') jumpToHomepagePosition(transition.start + portalTravel);
  }
  window.addEventListener('hashchange', goToFooter, { signal: events.signal });
  document.fonts.ready.then(() => {
    if (events.signal.aborted) return;
    ScrollTrigger.refresh();
    goToFooter();
  });

  return () => {
    events.abort();
    resize.disconnect();
    transition.kill();
    track.before(faq);
    home.replaceWith(footer);
    track.remove();
    for (const prop of ['clip-path', 'visibility', '--footer-content-opacity', '--footer-mark-opacity']) footer.style.removeProperty(prop);
    for (const attr of ['data-revealed', 'data-rail-dark', 'data-monogram-dark']) footer.removeAttribute(attr);
    panel.style.removeProperty('--v2-faq-height');
    faq.style.removeProperty('opacity');
    faq.style.removeProperty('visibility');
    faq.inert = false;
    footer.inert = false;
  };
}
