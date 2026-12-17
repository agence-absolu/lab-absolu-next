import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { jumpToHomepagePosition } from './homepage-v2-scroll';
import { splitTitle } from './split-titles';

const clamp = gsap.utils.clamp(0, 1);
const blend = gsap.utils.interpolate;
const ease = gsap.parseEase('power2.inOut');
const segment = (progress, start, end) => clamp((progress - start) / (end - start));

export function mountFixedCamera({ readingScene, statement, readingDot, expertise, projectShowcase, card }) {
  const panel = expertise.querySelector('.skills-panel');
  const punctuation = expertise.querySelector('.expertises-point');
  const expertiseDot = document.createElement('span');
  expertiseDot.className = 'v2-expertise-dot';
  expertiseDot.setAttribute('aria-hidden', 'true');
  punctuation.append(expertiseDot);
  const cardTrack = card.parentElement;
  const title = cardTrack.previousElementSibling;
  const grid = projectShowcase.querySelector('.case-grid');
  const stack = [...grid.children];
  const image = card.querySelector(':scope > img');
  const caption = [...card.children].filter(element => element !== image);
  const copy = expertise.querySelector('.skills-copy');
  const headline = expertise.querySelector('#skills-title');
  const letters = splitTitle(headline).chars;
  const rows = [...expertise.querySelectorAll('.skills-list details')];
  const tokens = splitTitle(statement.querySelector('.statement-text')).words;
  const statementExtras = [...statement.children].filter(element =>
    element !== readingDot && !element.matches('.statement-text'),
  );
  const statementPunctuation = statement.querySelector('.statement-punctuation');
  const punctuationToken = statementPunctuation.closest('.title-word');
  const support = [...copy.querySelectorAll(':scope > :not(h2)')];
  const displaced = [...support, ...rows].map(element => ({ element, shift: 0 }));
  const track = document.createElement('div');
  const frame = document.createElement('div');
  const project = document.createElement('section');
  track.className = 'v2-camera-track';
  frame.className = 'v2-camera-frame';
  project.className = 'v2-camera-project projects shell';
  project.id = 'projets';
  project.setAttribute('aria-labelledby', 'projects-title');

  readingScene.before(track);
  projectShowcase.removeAttribute('id');
  projectShowcase.classList.add('v2-project-continuation');
  cardTrack.append(grid);
  project.append(title, cardTrack);
  projectShowcase.hidden = true;
  frame.append(readingScene, expertise, project);
  track.append(frame);

  let lengths;
  let projectGeometry;
  let lines;
  let lastExpertiseProgress;
  let lastProjectProgress;
  let lastStackDistance;
  let dotTravel;
  let expertiseTimeline;
  let scrollTrigger;
  const abort = new AbortController();
  const setDotScaleX = gsap.quickSetter(readingDot, 'scaleX');
  const setDotScaleY = gsap.quickSetter(readingDot, 'scaleY');

  function measureLength() {
    const height = frame.clientHeight;
    const compact = frame.clientWidth <= 760;
    const reading = gsap.utils.clamp(520, 1180, height * 1.12);
    const hold = gsap.utils.clamp(220, 390, height * .38);
    const expertiseReveal = gsap.utils.clamp(330, 650, height * (compact ? .63 : .76));
    const expertiseHold = compact
      ? gsap.utils.clamp(260, 440, height * .49)
      : gsap.utils.clamp(490, 740, height * .67);
    const projectReveal = compact
      ? gsap.utils.clamp(360, 640, height * .73)
      : gsap.utils.clamp(660, 1040, height * .98);
    const morphEnd = reading + hold + expertiseReveal + expertiseHold + projectReveal;
    const projectStep = compact
      ? gsap.utils.clamp(460, 680, height * .70)
      : gsap.utils.clamp(900, 1100, height * 1.04);
    const firstProjectHold = projectStep * .30;
    lengths = {
      reading,
      expertiseStart: reading + hold,
      expertiseEnd: reading + hold + expertiseReveal,
      projectStart: reading + hold + expertiseReveal + expertiseHold,
      morphEnd, projectStep, firstProjectHold,
      end: morphEnd + firstProjectHold + projectStep * stack.length,
    };
    track.style.setProperty('--v2-camera-travel', lengths.end + 'px');
  }

  measureLength();

  function measure() {
    lastExpertiseProgress = undefined;
    lastProjectProgress = undefined;
    lastStackDistance = undefined;
    const frameBox = frame.getBoundingClientRect();
    const origin = expertiseDot.getBoundingClientRect();
    const source = statementPunctuation.getBoundingClientRect();
    const transform = getComputedStyle(punctuationToken).transform;
    const sourceShift = transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m42;
    dotTravel = {
      x: origin.left + origin.width / 2 - source.left - source.width / 2,
      y: origin.top + origin.height / 2 - source.top + sourceShift - source.height * .72 - 4.5,
      scale: origin.width / 9,
    };
    const destination = cardTrack.getBoundingClientRect();
    const width = card.offsetWidth;
    const height = card.offsetHeight;
    projectGeometry = {
      x: origin.left + origin.width / 2 - frameBox.left,
      y: origin.top + origin.height / 2 - frameBox.top,
      diameter: origin.width,
      compact: frameBox.width <= 760,
      width, height,
      stackTravel: frameBox.bottom - destination.top + 16,
      targetX: destination.left + destination.width / 2 - frameBox.left,
      targetY: destination.top + height / 2 - frameBox.top,
    };

    lines = [];
    let lineTop = -Infinity;
    for (const token of tokens) {
      const row = token.offsetTop;
      if (Math.abs(row - lineTop) > 5) {
        lines.push([]);
        lineTop = row;
      }
      lines.at(-1).push(token);
    }

    for (const item of displaced) {
      const box = item.element.getBoundingClientRect();
      item.left = box.left - frameBox.left;
      item.right = box.right - frameBox.left;
      item.top = box.top - frameBox.top - item.shift
        - (parseFloat(item.element.style.getPropertyValue('--v2-row-rise')) || 0);
      item.bottom = item.top + box.height;
    }
    buildExpertise();
  }

  // Sortie du manifeste ligne par ligne, puis entrée lettre à lettre de « Ce que
  // nous faisons », dans l'unité de progression de la scène (0 → 1). Les
  // lignes dépendent de la mise en page : la timeline se reconstruit à chaque
  // mesure. La sortie anime les mots, l'apparition (immersive.js) leurs
  // caractères : les deux opacités se multiplient sans se contrarier.
  function buildExpertise() {
    expertiseTimeline?.kill();
    expertiseTimeline = gsap.timeline({ paused: true, defaults: { ease: 'power2.inOut' } });
    const lastLineOffset = Math.min(.15, (lines.length - 1) * .033);
    lines.forEach((line, index) => {
      const offset = lines.length > 1 ? lastLineOffset * index / (lines.length - 1) : 0;
      // Débord négatif en haut et sur les côtés : accents et jambages ne sont
      // pas rognés tant que la ligne n'est pas en train de sortir.
      expertiseTimeline.fromTo(line,
        { clipPath: 'inset(-30% -10% 0% -10%)', yPercent: 0, opacity: 1 },
        { clipPath: 'inset(-30% -10% 100% -10%)', yPercent: -28, opacity: 0, duration: .26 },
        .02 + offset);
    });
    expertiseTimeline.fromTo(statementExtras, { opacity: 1 }, { opacity: 0, duration: .29 }, .02);
    letters.forEach((letter, index) => {
      expertiseTimeline.fromTo(letter, { yPercent: 130 }, { yPercent: 0, duration: .16, ease: 'power2.out' }, .44 + index * .008);
    });
    expertiseTimeline.time(lastExpertiseProgress ?? 0);
  }

  function paintExpertise(distance) {
    const progress = segment(distance, lengths.expertiseStart, lengths.expertiseEnd);
    if (progress === lastExpertiseProgress) return;
    lastExpertiseProgress = progress;
    expertiseTimeline.time(progress);
    // Au repos, aucun clip-path : rien à rogner ni à repeindre.
    if (!progress) gsap.set(tokens, { clearProps: 'clipPath' });
    const extraExit = ease(segment(progress, .02, .31));
    // Le fond noir arrive quand le manifeste s'efface, avant le titre blanc.
    panel.style.setProperty('--v2-panel-entry', ease(segment(progress, .34, .5)));
    statement.style.visibility = progress >= 1 ? 'hidden' : '';
    statement.inert = extraExit > .65;

    copy.style.setProperty('--v2-skills-support', ease(segment(progress, .76, .97)));
    rows.forEach((row, index) => {
      const start = .76 + index * .020;
      const entrance = ease(segment(progress, start, start + .12));
      row.style.setProperty('--v2-row-entry', entrance);
      row.style.setProperty('--v2-row-rise', (1 - entrance) * 10 + 'px');
    });

    const docked = progress >= .74;
    expertiseDot.style.visibility = docked ? '' : 'hidden';
    readingDot.style.opacity = docked ? '0' : '';
    if (progress === 0 || docked) {
      readingDot.style.removeProperty('translate');
      setDotScaleX(1);
      setDotScaleY(1);
      return;
    }
    const travel = ease(segment(progress, .44, .74));
    readingDot.style.translate = (dotTravel.x * travel) + 'px ' + (dotTravel.y * travel) + 'px';
    const scale = blend(1, dotTravel.scale, travel);
    setDotScaleX(scale);
    setDotScaleY(scale);
  }

  function paintProject(progress) {
    if (progress === lastProjectProgress) return;
    lastProjectProgress = progress;
    const { x, y, diameter, compact, width, height, targetX, targetY } = projectGeometry;
    // Expand the actual paint window. Its 20px corners stay in screen pixels.
    const growth = segment(progress, 0, 1);
    const expansion = growth * growth * (3 - 2 * growth);
    const cardWidth = blend(diameter, width, expansion);
    const cardHeight = blend(diameter, height, expansion);
    const travel = ease(segment(progress, .22, 1));
    const openingX = Math.min(x + (cardWidth - diameter) / 2, targetX + (width - cardWidth) / 2);
    const openingY = y + (cardHeight - diameter) / 2;
    const centerX = blend(openingX, targetX, travel);
    const centerY = blend(openingY, targetY, travel);
    const edgeLeft = centerX - cardWidth / 2;
    const edgeRight = centerX + cardWidth / 2;
    const edgeTop = centerY - cardHeight / 2;
    const edgeBottom = centerY + cardHeight / 2;
    const photo = ease(segment(progress, .27, .73));
    // Les textes blancs s'effacent avant le fond noir qui les porte.
    const release = 1 - ease(segment(progress, .36, .58));
    const pushStart = ease(segment(progress, .01, .17));
    const morphing = progress > 0 && progress < 1;
    const verticalInset = (height - cardHeight) / 2;
    const horizontalInset = (width - cardWidth) / 2;
    punctuation.classList.toggle('is-morphing', progress > 0);
    card.classList.toggle('v2-card-growing', morphing);
    card.style.transform = morphing
      ? 'translate(' + (centerX - targetX) + 'px,' + (centerY - targetY) + 'px)' : '';
    card.style.clipPath = morphing
      ? 'inset(' + verticalInset + 'px ' + horizontalInset + 'px round 20px)' : '';
    card.style.setProperty('--handoff-shade', photo);
    image.style.opacity = photo;

    // One displacement per column preserves the accordion's rhythm.
    // On mobile the copy and the rows share one column and move together.
    const displacement = [0, 0];
    const groupFor = index => compact || index < support.length ? 0 : 1;
    for (const [index, item] of displaced.entries()) {
      if (item.top < y - 28) continue;
      const group = groupFor(index);
      const distance = Math.max(item.left - edgeRight, edgeLeft - item.right, 0);
      const reach = 1 - ease(clamp(distance / 175));
      const clearance = Math.max(0, edgeBottom + 36 - item.top);
      displacement[group] = Math.max(displacement[group], reach * clearance * pushStart);
    }
    for (const [index, item] of displaced.entries()) {
      item.shift = displacement[groupFor(index)];
      const leftGap = Math.max(item.left - edgeRight, edgeLeft - item.right, 0);
      const verticalGap = Math.max(item.top + item.shift - edgeBottom, edgeTop - item.bottom - item.shift, 0);
      const nearby = 1 - ease(clamp(Math.hypot(leftGap, verticalGap) / 50));
      const clear = item.top < y - 28 ? 1 - nearby * ease(segment(progress, .08, .28)) : 1;
      item.element.style.setProperty('--v2-push-y', item.shift + 'px');
      item.element.style.setProperty('--v2-wave-ink', release * clear);
    }
    headline.style.setProperty('--v2-title-exit', 1 - ease(segment(progress, .18, .45)));
    panel.style.setProperty('--v2-panel-exit', 1 - ease(segment(progress, .52, .78)));
    caption.forEach(element => { element.style.opacity = ease(segment(progress, .67, .96)); });
    title.style.opacity = ease(segment(progress, .72, .97));
  }

  function render(trigger) {
    if (!projectGeometry) measure();
    const distance = trigger.progress * lengths.end;
    const revealExpertise = segment(distance, lengths.expertiseStart, lengths.expertiseEnd);
    const revealProjects = segment(distance, lengths.projectStart, lengths.morphEnd);
    const stackDistance = gsap.utils.clamp(0, lengths.projectStep * stack.length,
      distance - lengths.morphEnd - lengths.firstProjectHold);
    if (stackDistance !== lastStackDistance) paintStack(stackDistance);
    paintExpertise(distance);
    expertise.style.visibility = revealExpertise < .34 || revealProjects >= .92 ? 'hidden' : 'visible';
    expertise.toggleAttribute('inert', revealExpertise < .86 || revealProjects > .15);
    project.style.visibility = revealProjects > 0 ? 'visible' : 'hidden';
    project.toggleAttribute('inert', revealProjects < .93);
    paintProject(revealProjects);
  }

  function paintStack(stackDistance) {
    lastStackDistance = stackDistance;
    let active = card;
    stack.forEach((item, index) => {
      const turn = stackDistance / lengths.projectStep - index;
      const advance = segment(turn, 0, .82);
      const translate = '0 calc(' + ((1 - advance) * projectGeometry.stackTravel) + 'px + var(--stack-step))';
      if (item.style.translate !== translate) item.style.translate = translate;
      item.style.visibility = turn > 0 ? 'visible' : 'hidden';
      if (advance >= 1) active = item;
    });
    for (const item of [card, ...stack]) item.toggleAttribute('inert', item !== active);
  }

  function init() {
    // The camera is CSS sticky. ScrollTrigger only maps distance to the scene.
    scrollTrigger = ScrollTrigger.create({
      id: 'absolu-fixed-camera',
      trigger: track,
      start: 'top top',
      end: 'bottom bottom',
      onRefreshInit: measureLength,
      onRefresh(trigger) { measure(); render(trigger); },
      onUpdate: render,
    });
    const resize = new ResizeObserver(() => {
      measure();
      render(scrollTrigger);
    });
    resize.observe(panel);
    abort.signal.addEventListener('abort', () => resize.disconnect(), { once: true });

    function goToScene(hash) {
      const target = document.getElementById(hash.slice(1));
      if (!target || (!expertise.contains(target) && target !== project)) return false;
      const to = target === project ? lengths.morphEnd : (lengths.expertiseEnd + lengths.projectStart) / 2;
      if (target instanceof HTMLDetailsElement) target.open = true;
      jumpToHomepagePosition(scrollTrigger.start + to);
      return true;
    }

    document.addEventListener('click', event => {
      const link = event.target.closest('a[href^="#"]');
      if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !goToScene(link.hash)) return;
      event.preventDefault();
      history.pushState(null, '', link.hash);
    }, { signal: abort.signal });
    window.addEventListener('hashchange', () => goToScene(location.hash), { signal: abort.signal });
    if (location.hash) document.fonts.ready.then(() => {
      if (!abort.signal.aborted) goToScene(location.hash);
    });
  }

  function destroy() {
    abort.abort();
    scrollTrigger?.kill();
    track.before(readingScene, expertise);
    projectShowcase.hidden = false;
    projectShowcase.append(grid);
    projectShowcase.prepend(title, cardTrack);
    expertiseTimeline?.kill();
    // yPercent seul : x et y appartiennent au curseur (logo-billes.js).
    gsap.set(letters, { yPercent: 0 });
    gsap.set(tokens, { clearProps: 'clipPath,opacity,transform' });
    for (const item of [card, ...stack]) {
      item.inert = false;
      item.style.removeProperty("visibility");
      item.style.removeProperty("translate");
    }
    projectShowcase.id = 'projets';
    projectShowcase.classList.remove('v2-project-continuation');
    track.remove();
    statement.inert = false;
    expertise.inert = false;
    punctuation.classList.remove('is-morphing');
    expertiseDot.remove();
    readingDot.style.removeProperty('translate');
    gsap.set(statementExtras, { clearProps: 'opacity' });
    for (const element of [...statementExtras, statement, expertise, title, card, ...caption, readingDot]) {
      element.style.removeProperty('opacity');
      element.style.removeProperty('visibility');
    }
    card.classList.remove('v2-card-growing');
    card.style.removeProperty('transform');
    card.style.removeProperty('clip-path');
    card.style.removeProperty('--handoff-shade');
    image.style.removeProperty('opacity');
    panel.style.removeProperty('--v2-panel-entry');
    panel.style.removeProperty('--v2-panel-exit');
    headline.style.removeProperty('--v2-title-entry');
    headline.style.removeProperty('--v2-title-exit');
    for (const element of [headline]) {
      element.style.removeProperty('transform');
      element.style.removeProperty('clip-path');
      element.style.removeProperty('opacity');
    }
    for (const element of new Set([copy, ...displaced.map(item => item.element)])) {
      for (const prop of ['--v2-skills-support', '--v2-row-entry', '--v2-row-rise', '--v2-push-y', '--v2-wave-ink']) element.style.removeProperty(prop);
    }
    setDotScaleX(1);
    setDotScaleY(1);
  }

  return { track, readingDistance: () => lengths.reading, init, destroy };
}

