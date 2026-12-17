import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { logoWidth, portalParticle } from './portal-particle';
import { mountFixedCamera } from './homepage-v2-camera';
import { splitTitle } from './split-titles';
import { mountHeroWave } from './hero-wave';

gsap.registerPlugin(ScrollTrigger);
const page = document.querySelector('.immersive-page');
const query = gsap.matchMedia();
const homepageV2 = page?.classList.contains('homepage-v2');

const motionPreference = '(prefers-reduced-motion: no-preference)';
// Part de la course du cercle pendant laquelle le manifeste commence déjà à se
// lire (homepage-v2) : 0,3 = la lecture démarre à 70 % de l'ouverture.
const readingLead = homepageV2 ? .3 : 0;
const immersiveConditions = homepageV2
  ? { motion: motionPreference, camera: '(min-height: 550px)' }
  : { motion: motionPreference };

if (page) query.add(immersiveConditions, ({ conditions }) => {
  if (!conditions.motion) return;
  const sequence = page.querySelector('.hero-sequence');
  const hero = sequence.querySelector('.hero');
  const logo = hero.querySelector('.hero-logo');
  const dot = hero.querySelector('.portal-dot');
  const readingScene = page.querySelector('.statement-sequence');
  const statement = readingScene.querySelector('.statement');
  const statementSplit = splitTitle(statement.querySelector('.statement-text'));
  const tokens = statementSplit.words;
  const tokenChars = tokens.map(word => statementSplit.chars.filter(char => word.contains(char)));
  // « L'agence », hors du parcours du point de lecture : il s'écrit lettre par
  // lettre quand la scène devient visible, et s'efface à l'envers si l'on remonte.
  const eyebrow = statement.querySelector(':scope > .eyebrow');
  const introTargets = eyebrow
    ? [...eyebrow.querySelectorAll(':scope > i'), ...splitTitle(eyebrow).chars]
    : [];
  const statementIntro = gsap.fromTo(introTargets, { opacity: 0 }, {
    opacity: 1, duration: .25, ease: 'none', stagger: .025, paused: true,
  });
  let readingReady = false;
  const readingDot = statement.querySelector('.statement-dot');
  const handoff = page.querySelector('.project-handoff');
  const panel = page.querySelector('.skills-panel');

  page.classList.add('is-immersive');
  page.style.setProperty('--v2-reading-lead', readingLead);
  const camera = conditions.camera ? mountFixedCamera({
    readingScene, statement, readingDot, card: handoff,
    expertise: panel.closest('#expertises'),
    projectShowcase: handoff.closest('#projets'),
  }) : undefined;

  function portalGeometry() {
    const ratio = logo.getBoundingClientRect().width / logoWidth;
    const logoBounds = logo.getBoundingClientRect();
    const heroBounds = hero.getBoundingClientRect();
    const x = logoBounds.left - heroBounds.left + portalParticle.x * ratio;
    const y = logoBounds.top - heroBounds.top + portalParticle.y * ratio;
    const radius = Math.hypot(Math.max(x, heroBounds.width - x), Math.max(y, heroBounds.height - y));
    return { x, y, ratio, startScale: portalParticle.radius * ratio / 5, endScale: (radius + 2) / 5 };
  }

  const intro = hero.querySelector('.v2-intro');
  const heroLinks = [...hero.querySelectorAll('.featured, .hero-services, .v2-intro')];
  let covered = false;
  let portalStarted = false;
  // Éléments repoussés par l'onde du cercle. Sur homepage-v2, ce qui entoure
  // le logo reste en place : seul le logo réagit à l'onde (portal-wave).
  const displaced = homepageV2 ? [] : [
    [intro ?? hero.querySelector('.hero-copy p'), 78],
    [hero.querySelector('.hero-services'), 105],
    [hero.querySelector('.featured'), 152],
    [hero.querySelector('.coordinates'), 62],
  ].map(([element, amplitude]) => ({
    element, amplitude,
    x: gsap.quickSetter(element, 'x', 'px'),
    y: gsap.quickSetter(element, 'y', 'px'),
    dx: 0, dy: 0,
  }));
  // homepage-v2 : seuls la carte et son onglet ondulent (surcouche WebGL). Le
  // reste (coordonnées, intro, bouton de contact, métiers) ne bouge pas
  // jusqu'à ce que le cercle le recouvre.
  const heroWave = homepageV2 ? mountHeroWave({
    hero,
    // Chacun est remplacé par sa capture quand l'onde l'atteint.
    elements: [...hero.querySelectorAll('.featured > .v2-cta, .featured > .magnet')],
    origin: () => portalGeometry(),
  }) : undefined;
  let origin;
  let lastRadius;
  function measureWave() {
    lastRadius = undefined;
    origin = portalGeometry();
    heroWave?.refresh();
    const heroBox = hero.getBoundingClientRect();
    for (const item of displaced) {
      const box = item.element.getBoundingClientRect();
      const left = box.left - heroBox.left - item.dx;
      const top = box.top - heroBox.top - item.dy;
      const nearX = gsap.utils.clamp(left, left + box.width, origin.x);
      const nearY = gsap.utils.clamp(top, top + box.height, origin.y);
      item.contact = Math.hypot(nearX - origin.x, nearY - origin.y);
      const dx = left + box.width / 2 - origin.x;
      const dy = top + box.height / 2 - origin.y;
      const distance = Math.hypot(dx, dy) || 1;
      item.directionX = dx / distance;
      item.directionY = dy / distance;
    }
  }

  function pushWave() {
    const radius = homepageV2 && !portalStarted ? 0 : 5 * Number(gsap.getProperty(dot, 'scale'));
    if (radius === lastRadius) return;
    lastRadius = radius;
    for (const item of displaced) {
      const advance = gsap.utils.clamp(0, 1, (radius - item.contact + 30) / 164);
      const displacement = item.amplitude * Math.sin(advance * Math.PI / 2);
      item.dx = displacement * item.directionX;
      item.dy = displacement * item.directionY;
      item.x(item.dx);
      item.y(item.dy);
    }
    heroWave?.update(radius);
    logo.dispatchEvent(new CustomEvent('portal-wave', { detail: radius }));
  }
  measureWave();
  // Scrub d'une seconde : le cercle rattrape le scroll en différé. Tout ce qui
  // dépend de son avancée suit donc la progression de la timeline, pas celle
  // du scroll : le manifeste n'apparaît qu'une fois l'écran couvert.
  function followPortal(progress) {
    if (homepageV2) {
      portalStarted = progress > 0;
      dot.style.opacity = progress > 0 ? '1' : '0';
    }
    pushWave();
    const next = progress > .94;
    if (next !== covered) heroLinks.forEach(link => { link.inert = next; });
    covered = next;
    if (homepageV2) hero.toggleAttribute('data-portal-covered', next);
    const ready = progress >= Math.min(.94, 1 - readingLead);
    readingScene.classList.toggle('is-reading-ready', ready);
    if (ready !== readingReady) {
      readingReady = ready;
      if (ready) statementIntro.play();
      else statementIntro.reverse();
    }
  }
  // Un recalcul (rechargement, redimensionnement) repasse le cercle par zéro puis
  // le remet en place sans onUpdate : le manifeste resterait masqué.
  let portal;
  function syncPortal() {
    measureWave();
    if (portal) followPortal(portal.progress());
  }
  portal = gsap.timeline({
    defaults: { ease: 'none' },
    // homepage-v2 : la séquence est rallongée d'un écran (--v2-hero-hold) pour que
    // le hero reste fixe derrière le cercle. L'ouverture, elle, finit au même point.
    scrollTrigger: { trigger: sequence, start: 'top top', end: homepageV2 ? 'bottom 200%' : 'bottom bottom', scrub: 1, invalidateOnRefresh: true, onRefresh: syncPortal },
    onUpdate: () => followPortal(portal.progress()),
  });
  portal
    .fromTo(dot, {
      x: () => portalGeometry().x - 5, y: () => portalGeometry().y - 5,
      scale: () => portalGeometry().startScale, visibility: 'hidden',
    }, { scale: () => portalGeometry().startScale + 8, visibility: 'visible', duration: .33, ease: 'sine.inOut' })
    .to(dot, { scale: () => portalGeometry().endScale * .42, duration: .34, ease: 'sine.inOut' })
    .to(dot, { scale: () => portalGeometry().endScale, duration: .33, ease: 'sine.in' });
  followPortal(portal.progress());

  const reading = { progress: 0 };
  const setReadingX = gsap.quickSetter(readingDot, 'x', 'px');
  const setReadingY = gsap.quickSetter(readingDot, 'y', 'px');
  let readingPositions = [];
  let readingLength = 0;
  let revealTimeline;
  // homepage-v2 : le point tient lieu de point final, posé sur la ligne de base.
  // Une lettre n'apparaît qu'une fois dépassée. En bout de ligne, il glisse par
  // l'interligne jusqu'au début de la suivante et les lettres l'attendent.
  // Longueur du fondu d'une lettre, en pixels parcourus par le point.
  const LETTER_FADE = 26;

  function locateLetters() {
    const frame = statement.getBoundingClientRect();
    const size = camera.sizeDot();
    const probe = document.createElement('span');
    probe.style.cssText = 'display:inline-block;width:0;height:0';
    tokens[0].append(probe);
    const baseline = probe.getBoundingClientRect().bottom - tokens[0].getBoundingClientRect().top;
    probe.remove();
    const letters = tokens.flatMap((token, index) => {
      // Décalage de sortie du manifeste (homepage-v2-camera.js), à ignorer ici.
      const { transform } = getComputedStyle(token);
      const shift = transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m42;
      const y = token.getBoundingClientRect().top - shift - frame.top + baseline - size;
      return tokenChars[index].map(char => {
        const { left, right } = char.getBoundingClientRect();
        return { left: left - frame.left, right: right - frame.left, y };
      });
    });
    const mark = statement.querySelector('.statement-punctuation').getBoundingClientRect();
    const gap = mark.left - frame.left + mark.width / 2 - size / 2 - letters.at(-1).right;

    let distance = 0;
    const reveals = [];
    readingPositions = [{ at: 0, x: letters[0].left, y: letters[0].y }];
    for (const { left, right, y } of letters) {
      const previous = readingPositions.at(-1);
      if (Math.abs(y - previous.y) > 5) {
        distance += Math.max(60, Math.abs(previous.x - left) * .8 + y - previous.y);
        readingPositions.push({ at: distance, x: left, y, breaks: true });
      }
      distance += Math.max(1, right + gap - readingPositions.at(-1).x);
      readingPositions.push({ at: distance, x: right + gap, y });
      reveals.push(distance);
    }
    readingLength = reveals.at(-1) + LETTER_FADE;
    revealTimeline?.kill();
    revealTimeline = gsap.timeline({ paused: true });
    tokenChars.flat().forEach((char, index) => {
      revealTimeline.fromTo(char, { opacity: 0 }, {
        opacity: 1, ease: 'none', duration: LETTER_FADE / readingLength,
      }, reveals[index] / readingLength);
    });
  }

  function paintReadingDot() {
    const distance = reading.progress * readingLength;
    const next = readingPositions.findIndex(stop => stop.at > distance);
    const there = readingPositions.at(next);
    const here = next > 0 ? readingPositions[next - 1] : there;
    const fraction = there === here ? 1 : (distance - here.at) / (there.at - here.at);
    const smooth = value => value * value * (3 - 2 * value);
    const part = (from, to) => smooth(gsap.utils.clamp(0, 1, (fraction - from) / (to - from)));
    setReadingX(gsap.utils.interpolate(here.x, there.x, there.breaks ? part(.12, .9) : fraction));
    // Passage à la ligne : descente dans l'interligne, puis sur la ligne de base.
    setReadingY(gsap.utils.interpolate(here.y, there.y,
      there.breaks ? (part(0, .3) + part(.72, 1)) / 2 : fraction));
    camera.paintDot();
  }

  function locateWords() {
    if (camera) {
      locateLetters();
      return;
    }
    const frame = statement.getBoundingClientRect();
    // Le point part juste avant le premier mot pour le balayer lui aussi, puis
    // s'arrête après chaque mot.
    const first = tokens[0].getBoundingClientRect();
    const start = { x: first.left - frame.left - 14, y: first.top - frame.top + first.height * .72 };
    readingPositions = [start, ...tokens.map(token => {
      const bounds = token.getBoundingClientRect();
      return { x: bounds.right - frame.left + 5, y: bounds.top - frame.top + bounds.height * .72 };
    })];
    buildReveal();
  }

  // Apparition caractère par caractère, dans l'unité de reading.progress :
  // chaque mot se dévoile pendant que le point le parcourt, de son arrêt
  // précédent (juste avant le premier mot, pour celui-ci) au sien.
  function buildReveal() {
    revealTimeline?.kill();
    revealTimeline = gsap.timeline({ paused: true });
    const span = 1 / (readingPositions.length - 1);
    tokenChars.forEach((chars, index) => {
      revealTimeline.fromTo(chars, { opacity: 0 }, {
        opacity: 1, ease: 'none', duration: span * .5,
        stagger: { amount: span * .5 },
      }, index * span);
    });
  }

  function revealWords() {
    if (!readingPositions.length) return;
    // Les intitulés du menu s'effacent avec l'arrivée du manifeste.
    if (homepageV2) page.toggleAttribute('data-rail-compact', reading.progress > .01);
    readingScene.classList.toggle('reading-complete', reading.progress >= (camera ? 1 : .9));
    if (camera) {
      paintReadingDot();
    } else {
      const position = reading.progress * (readingPositions.length - 1);
      const index = Math.floor(position);
      const here = readingPositions[index];
      const there = readingPositions[index + 1] ?? here;
      setReadingX(gsap.utils.interpolate(here.x, there.x, position - index));
      setReadingY(gsap.utils.interpolate(here.y, there.y, position - index));
    }
    revealTimeline.time(reading.progress);
  }
  locateWords();
  gsap.to(reading, {
    progress: 1, ease: 'none', onUpdate: revealWords,
    scrollTrigger: {
      trigger: camera?.track ?? readingScene,
      start: 'top top',
      end: camera ? () => '+=' + camera.readingDistance() : 'bottom bottom',
      // Même retard d'une seconde que le cercle sur homepage-v2 : la lecture
      // démarre quand la scène apparaît, au lieu d'avoir pris de l'avance.
      scrub: homepageV2 ? 1 : true,
      onRefresh: () => { locateWords(); revealWords(); },
    },
  });
  revealWords();

  const handoffTrack = handoff.parentElement;
  const projectsHead = handoffTrack.previousElementSibling;
  const morph = { progress: 0 };
  const easeGrowth = gsap.parseEase('power2.inOut');
  const handoffElements = [...handoff.children];
  if (!homepageV2) gsap.set(handoff, { transformOrigin: 'top left' });
  let morphTrigger;
  function paintHandoff() {
    const stop = readingPositions.at(-1);
    if (!stop || !morphTrigger) return;
    const progress = morph.progress;
    const growth = easeGrowth(progress);
    const track = handoffTrack.getBoundingClientRect();
    const cardWidth = handoff.offsetWidth;
    const cardHeight = handoff.offsetHeight;
    const cardX = track.left + (track.width - cardWidth) / 2;
    const pointX = statement.getBoundingClientRect().left + stop.x;
    const pointY = morphTrigger.start - window.scrollY + stop.y;
    const width = gsap.utils.interpolate(9, cardWidth, growth);
    const height = gsap.utils.interpolate(9, cardHeight, growth);

    readingDot.style.visibility = progress > 0 ? 'hidden' : '';
    handoff.style.visibility = progress > 0 ? 'visible' : 'hidden';
    handoff.style.transform = progress >= 1 ? '' :
      `translate(${(pointX - cardX) * (1 - growth)}px, ${(pointY - track.top) * (1 - growth)}px) scale(${width / cardWidth}, ${height / cardHeight})`;
    handoff.style.borderRadius = progress >= 1 ? '' : `${gsap.utils.interpolate(50, 2, growth)}%`;
    const imageReveal = gsap.utils.clamp(0, 1, (progress - .38) / .40);
    const copyReveal = gsap.utils.clamp(0, 1, (progress - .66) / .27);
    projectsHead.style.opacity = gsap.utils.clamp(0, 1, (progress - .8) / .2);
    projectsHead.style.visibility = progress > .8 ? 'visible' : 'hidden';
    handoff.style.setProperty('--handoff-shade', imageReveal);
    handoffElements.forEach(element => {
      element.style.opacity = element instanceof HTMLImageElement ? imageReveal : copyReveal;
    });
  }
  if (!homepageV2) {
    const morphTween = gsap.to(morph, {
      progress: 1, ease: 'none', onUpdate: paintHandoff,
      scrollTrigger: {
        trigger: readingScene,
        start: 'bottom bottom',
        endTrigger: handoffTrack,
        end: 'top 18%',
        scrub: true,
        onRefresh: paintHandoff,
      },
    });
    morphTrigger = morphTween.scrollTrigger;
    paintHandoff();
  }

  camera?.init();

  if (!camera) gsap.fromTo(panel, { '--expertise-progress': 0 }, {
    '--expertise-progress': 1, ease: 'none',
    scrollTrigger: { trigger: panel, start: 'top 78%', end: 'bottom 60%', scrub: true },
  });

  document.fonts.ready.then(() => ScrollTrigger.refresh());
  return () => {
    camera?.destroy();
    heroWave?.destroy();
    heroLinks.forEach(link => { link.inert = false; });
    hero.removeAttribute('data-portal-covered');
    page.removeAttribute('data-rail-compact');
    for (const item of displaced) gsap.set(item.element, { clearProps: 'transform' });
    logo.dispatchEvent(new CustomEvent('portal-wave', { detail: 0 }));
    dot.style.removeProperty('opacity');
    revealTimeline?.kill();
    statementIntro.kill();
    gsap.set([...statementSplit.chars, ...introTargets], { clearProps: 'opacity' });
    readingScene.classList.remove('is-reading-ready', 'reading-complete');
    gsap.set(readingDot, { clearProps: 'transform,visibility' });
    gsap.set(handoff, { clearProps: 'transform,visibility,borderRadius,--handoff-shade' });
    handoffElements.forEach(element => element.style.removeProperty('opacity'));
    projectsHead.style.removeProperty('opacity');
    projectsHead.style.removeProperty('visibility');
    page.classList.remove('is-immersive');
    page.style.removeProperty('--v2-reading-lead');
  };
});

if (page) query.add('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)', () => {
  const cursor = Object.assign(document.createElement('div'), { className: 'immersive-cursor' });
  cursor.setAttribute('aria-hidden', 'true');
  page.append(cursor);
  const x = gsap.quickSetter(cursor, 'x', 'px');
  const y = gsap.quickSetter(cursor, 'y', 'px');
  const scale = gsap.quickTo(cursor, 'scale', { duration: .22, ease: 'power2.out' });
  let dock;
  let trackedCard;
  const handoffTrack = page.querySelector('.handoff-track');
  const featured = page.querySelector(".featured");
  function release() {
    dock?.classList.remove('cursor-docked');
    dock = null;
    featured.style.removeProperty("--hero-x");
    featured.style.removeProperty("--hero-y");
    featured.style.removeProperty("--yellow-x");
    featured.style.removeProperty("--yellow-y");
    handoffTrack.style.removeProperty("--case-x");
    handoffTrack.style.removeProperty("--case-y");
    if (trackedCard) {
      trackedCard.style.removeProperty('--case-x');
      trackedCard.style.removeProperty('--case-y');
      trackedCard = null;
    }
  }
  function hide() {
    release();
    cursor.style.visibility = 'hidden';
    page.classList.remove('has-dot-cursor');
  }
  function move(event) {
    if (event.pointerType !== 'mouse' || !event.target.closest('main, .footer') || event.target.closest('.rail, .project-menu')) {
      hide();
      return;
    }
    // Sur homepage-v2, les cartes sont animées par card-drift.js.
    const target = homepageV2 ? null : event.target.closest('.case-target');
    if (trackedCard && trackedCard !== target) {
      trackedCard.style.removeProperty('--case-x');
      trackedCard.style.removeProperty('--case-y');
    }
    trackedCard = target;
    if (target) {
      const box = target.getBoundingClientRect();
      target.style.setProperty('--case-x', ((event.clientX - box.left) / box.width - .5) * 12 + 'px');
      target.style.setProperty('--case-y', ((event.clientY - box.top) / box.height - .5) * 12 + 'px');
    }
    const featureCard = homepageV2 ? null : event.target.closest('.featured .magnet');
    const yellow = event.target.closest(homepageV2 ? '.v2-cta--tab, .contact-footer-link' : '.featured .hero-arrow');
    const largeCard = homepageV2 ? null : event.target.closest('.handoff-track');
    for (const [hit, owner, prefix, range] of [
      [featureCard, featured, '--hero', 24],
      [homepageV2 ? null : yellow, featured, '--yellow', 24],
      [largeCard, handoffTrack, '--case', 18],
    ]) {
      if (hit) {
        const box = owner.getBoundingClientRect();
        const clamp = gsap.utils.clamp(-.5, .5);
        const bounds = yellow === hit ? yellow.getBoundingClientRect() : box;
        owner.style.setProperty(prefix + '-x', clamp((event.clientX - bounds.left) / bounds.width - .5) * range + 'px');
        owner.style.setProperty(prefix + '-y', clamp((event.clientY - bounds.top) / bounds.height - .5) * range + 'px');
      } else {
        owner.style.removeProperty(prefix + '-x');
        owner.style.removeProperty(prefix + '-y');
      }
    }
    const ring = event.target.closest(homepageV2
      ? '.circle-cta > span, .featured-controls button'
      : '.circle-cta > span');
    if (homepageV2) {
      const overCard = event.target.closest('.project-card, .project-handoff, .case-target, .featured-controls');
      const overBlue = event.target.closest('.hero:not([data-portal-covered])');
      const bright = !yellow && (overCard || overBlue || event.target.closest('.footer'));
      cursor.style.setProperty('--cursor-ink', bright ? '#e8ff00' : '#3e78ff');
      cursor.classList.toggle('is-inverting', Boolean(event.target.closest('.statement-text, #skills-title, #projects-title, #faq-title')));
    }
    if (dock !== ring) dock?.classList.remove('cursor-docked');
    dock = ring;
    dock?.classList.add('cursor-docked');

    x(event.clientX - 6);
    y(event.clientY - 6);
    cursor.style.visibility = ring ? 'hidden' : 'visible';
    page.classList.add('has-dot-cursor');
    scale(event.target.closest('a, button, summary') ? 1.2 : 1);
  }
  document.addEventListener('pointermove', move, { passive: true });
  document.documentElement.addEventListener('pointerleave', hide);
  window.addEventListener('blur', hide);
  return () => {
    hide();
    document.removeEventListener('pointermove', move);
    document.documentElement.removeEventListener('pointerleave', hide);
    window.removeEventListener('blur', hide);
    cursor.remove();
  };
});

if (page) query.add('(prefers-reduced-motion: no-preference)', () => {
  const footer = page.querySelector('.footer');
  const terms = [...footer.querySelectorAll('.footer-term')];
  if (!terms.length) return;
  let visible = false;
  const timeline = gsap.timeline({ paused: true, repeat: -1 });

  terms.forEach((current, index) => {
    const next = terms[(index + 1) % terms.length];
    const start = index * 4.1 + 3.42;
    timeline
      .set(next, { yPercent: 66, opacity: 0, filter: 'blur(10px)' }, start)
      .to(current, { yPercent: -44, opacity: 0, filter: 'blur(8px)', duration: .42, ease: 'power2.in' }, start)
      .to(next, { yPercent: 0, opacity: 1, filter: 'blur(0px)', duration: .5, ease: 'power3.out' }, start + .27);
  });

  function sync() {
    timeline.paused(!visible || document.hidden);
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }, { threshold: .22 });
  document.addEventListener('visibilitychange', sync);
  observer.observe(footer);
  return () => {
    observer.disconnect();
    document.removeEventListener('visibilitychange', sync);
  };
});
const rail = page?.querySelector('.rail');
if (rail && !homepageV2) {
  const links = [...rail.querySelectorAll('.monogram, nav a, nav button')];
  let pending = false;
  function refreshRail() {
    pending = false;
    const entries = links.map(link => [link, document.querySelector(link.hash || '#' + link.dataset.section)]);
    const atBottom = window.scrollY + innerHeight >= document.documentElement.scrollHeight - 3;
    const active = atBottom ? document.querySelector('#contact') : entries
      .map(([,section]) => section)
      .filter(section => section.getBoundingClientRect().top <= innerHeight * .42)
      .sort((a,b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).at(-1);
    for (const [link, section] of entries) {
      if (active === section) link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    }
  }
  function queueRail() {
    if (!pending) {
      pending = true;
      requestAnimationFrame(refreshRail);
    }
  }
  addEventListener('scroll', queueRail, { passive:true });
  addEventListener('resize', queueRail, { passive:true });
  requestAnimationFrame(refreshRail);
}
