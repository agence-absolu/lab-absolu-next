import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { jumpToHomepagePosition } from './homepage-v2-scroll';
import { splitTitle } from './split-titles';
import { tallestAccordion } from './tallest-accordion';

const clamp = gsap.utils.clamp(0, 1);
const blend = gsap.utils.interpolate;
const ease = gsap.parseEase('power2.inOut');
// Trajet du point bleu : départ souple, puis long freinage jusqu'à sa place.
const settle = progress => 1 - (1 - progress ** 1.5) ** 4;
const segment = (progress, start, end) => clamp((progress - start) / (end - start));
// Part du trajet « expertises → projets » où la carte a fini de grandir. Elle
// recouvre alors le bloc noir ; le titre des projets peut sortir de derrière.
const CARD_GROWN = .7;
// Le point bleu se pose à côté de « Ce que nous faisons ».
const DOT_DOCKED = .74;
// « Nos projets » sort juste après, pour avoir le temps de rentrer au retour
// avant que la carte ne rétrécisse.
const TITLE_OUT = .72;
// « Tous nos projets » sort à son tour, et la carte suivante arrive avec lui.
const LINK_OUT = .81;
// Arrivée sur #projets (adresse ou lien) : titre en place, carte suivante encore
// sous la première.
const PROJECTS_STOP = .9;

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
  const statementText = statement.querySelector('.statement-text');
  const tokens = splitTitle(statementText).words;
  const statementExtras = [...statement.children].filter(element =>
    element !== readingDot && !element.matches('.statement-text'),
  );
  const projectsTitle = title.querySelector('h2');
  const projectsLink = title.querySelector('.v2-cta');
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
  let dotTarget;
  let dotProgress = 0;
  let covered;
  const headings = { title: { reveal: 0 }, link: { reveal: 0 } };
  let expertiseTimeline;
  let scrollTrigger;
  const abort = new AbortController();
  const setDotScaleX = gsap.quickSetter(readingDot, 'scaleX');
  const setDotScaleY = gsap.quickSetter(readingDot, 'scaleY');

  function measureLength() {
    const height = frame.clientHeight;
    const compact = frame.clientWidth <= 760;
    const reading = gsap.utils.clamp(600, 1370, height * 1.3);
    const hold = gsap.utils.clamp(220, 390, height * .38);
    const expertiseReveal = gsap.utils.clamp(330, 650, height * (compact ? .63 : .76));
    // Pause entre l'arrivée du point et son départ vers la carte, moins ce que la
    // fin de l'entrée du bloc noir en occupe déjà.
    const dotRest = compact
      ? gsap.utils.clamp(170, 290, height * .33)
      : gsap.utils.clamp(290, 455, height * .43);
    const expertiseHold = dotRest - expertiseReveal * (1 - DOT_DOCKED);
    const projectReveal = compact
      ? gsap.utils.clamp(360, 640, height * .73)
      : gsap.utils.clamp(660, 1040, height * .98);
    const morphEnd = reading + hold + expertiseReveal + expertiseHold + projectReveal;
    const projectStep = compact
      ? gsap.utils.clamp(460, 680, height * .70)
      : gsap.utils.clamp(900, 1100, height * 1.04);
    const stackStart = morphEnd - projectReveal * (1 - LINK_OUT);
    lengths = {
      reading,
      expertiseStart: reading + hold,
      expertiseEnd: reading + hold + expertiseReveal,
      projectStart: reading + hold + expertiseReveal + expertiseHold,
      morphEnd, projectStep, stackStart,
      end: stackStart + projectStep * stack.length,
    };
    track.style.setProperty('--v2-camera-travel', lengths.end + 'px');
  }

  measureLength();

  // Le bloc noir et la carte projet occupent le même rectangle, assez bas pour
  // laisser la place au titre des projets. Si l'écran est trop court, la carte
  // perd la hauteur qui manque et le bloc noir s'efface derrière elle.
  function layoutScene() {
    const height = frame.clientHeight;
    frame.style.setProperty('--v2-panel-height', '0px');
    const panelHeight = tallestAccordion(panel, rows);
    const head = title.offsetHeight;
    const cardTop = Math.round(Math.max((height - panelHeight) / 2, head + 16));
    // 44 px sous la carte : les tranches des projets empilés (--stack-step).
    const cardHeight = Math.min(panelHeight, height - 44 - cardTop);
    const panelTop = Math.max(12, Math.min(cardTop, height - 12 - panelHeight));
    covered = cardHeight === panelHeight && panelTop === cardTop;
    frame.style.setProperty('--v2-panel-height', panelHeight + 'px');
    frame.style.setProperty('--v2-panel-top', panelTop + 'px');
    frame.style.setProperty('--v2-card-height', cardHeight + 'px');
    frame.style.setProperty('--v2-head-top', cardTop - head + 'px');
    return head;
  }

  function measure() {
    const head = layoutScene();
    lastExpertiseProgress = undefined;
    lastProjectProgress = undefined;
    lastStackDistance = undefined;
    const frameBox = frame.getBoundingClientRect();
    const origin = expertiseDot.getBoundingClientRect();
    // Arrivée du point de lecture, dans le repère de ses x et y.
    const source = statement.getBoundingClientRect();
    const size = sizeDot();
    dotTarget = {
      x: origin.left + origin.width / 2 - source.left - size / 2,
      y: origin.top + origin.height / 2 - source.top - size / 2,
      scale: origin.width / size,
    };
    const destination = cardTrack.getBoundingClientRect();
    const width = card.offsetWidth;
    const height = card.offsetHeight;
    projectGeometry = {
      x: origin.left + origin.width / 2 - frameBox.left,
      y: origin.top + origin.height / 2 - frameBox.top,
      diameter: origin.width,
      head, width, height,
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

    const docked = progress >= DOT_DOCKED;
    expertiseDot.style.visibility = docked ? '' : 'hidden';
    readingDot.style.opacity = docked ? '0' : '';
    dotProgress = docked ? 0 : settle(segment(progress, .44, DOT_DOCKED));
    const scale = blend(1, dotTarget.scale, dotProgress);
    setDotScaleX(scale);
    setDotScaleY(scale);
    paintDot();
  }

  // La lecture suit le défilement avec du retard : le point peut quitter le
  // manifeste avant d'en avoir atteint la fin. Le trajet part donc de sa position
  // du moment, et immersive.js le recalcule dès qu'elle change.
  function sizeDot() {
    // Taille d'un point final dans le corps du manifeste.
    const size = Math.max(5, parseFloat(getComputedStyle(statementText).fontSize) * .165);
    readingDot.style.width = readingDot.style.height = size + 'px';
    return size;
  }

  function paintDot() {
    if (!dotProgress) {
      readingDot.style.removeProperty('translate');
      return;
    }
    const x = (dotTarget.x - gsap.getProperty(readingDot, 'x')) * dotProgress;
    const y = (dotTarget.y - gsap.getProperty(readingDot, 'y')) * dotProgress;
    readingDot.style.translate = x + 'px ' + y + 'px';
  }

  // « Nos projets » et « Tous nos projets » sortent de derrière la carte en durée
  // fixe : le défilement les déclenche, il ne les pilote pas. Le lien garde un
  // léger retard sur le titre, même si un défilement rapide les déclenche ensemble.
  function revealHeading(name, shown) {
    const heading = headings[name];
    if (heading.shown === shown) return;
    heading.shown = shown;
    const lag = name === 'link' && shown ? Math.max(0, .12 - headings.title.tween.time()) : 0;
    heading.tween?.kill();
    heading.tween = gsap.to(heading, {
      reveal: shown ? 1 : 0,
      delay: lag,
      duration: shown ? 1 : .3,
      ease: shown ? 'expo.out' : 'power2.out',
      onUpdate: paintHeadings,
    });
  }

  function paintHeadings() {
    const { head } = projectGeometry;
    const { title: heading, link } = headings;
    projectsTitle.style.translate = '0 ' + (1 - heading.reveal) * head + 'px';
    projectsTitle.style.opacity = heading.reveal;
    projectsLink.style.translate = '0 ' + (1 - link.reveal) * head + 'px';
    // Pendant le retour, la carte peut rétrécir avant la fin du mouvement : rien ne
    // doit alors dépasser sous son bord supérieur, par-dessus le bloc noir.
    title.style.clipPath = heading.shown && link.shown ? '' : 'inset(-50vh -50vw 0)';
    projectsTitle.style.visibility = heading.reveal ? '' : 'hidden';
    projectsLink.style.visibility = link.reveal ? '' : 'hidden';
  }

  function paintProject(progress) {
    if (progress === lastProjectProgress) return;
    lastProjectProgress = progress;
    const { x, y, diameter, head, width, height, targetX, targetY } = projectGeometry;
    // Expand the actual paint window. Its 20px corners stay in screen pixels.
    // Du point à la carte en un seul mouvement : elle reste toujours dans le
    // rectangle final et recouvre le contenu du bloc noir, qui ne bouge pas.
    const growth = segment(progress, 0, CARD_GROWN);
    const expansion = growth * growth * (3 - 2 * growth);
    const cardWidth = blend(diameter, width, expansion);
    const cardHeight = blend(diameter, height, expansion);
    const centerX = blend(x, targetX, expansion);
    const centerY = blend(y, targetY, expansion);
    const photo = ease(segment(progress, .2, .58));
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
    panel.style.opacity = covered ? '' : 1 - ease(segment(progress, .4, CARD_GROWN));

    caption.forEach(element => { element.style.opacity = ease(segment(progress, CARD_GROWN - .04, .9)); });
    // Une fois la carte en place, le titre sort de derrière elle, puis le lien.
    revealHeading('title', progress > TITLE_OUT);
    revealHeading('link', progress > LINK_OUT);
    paintHeadings();
  }

  function render(trigger) {
    if (!projectGeometry) measure();
    const distance = trigger.progress * lengths.end;
    const revealExpertise = segment(distance, lengths.expertiseStart, lengths.expertiseEnd);
    const revealProjects = segment(distance, lengths.projectStart, lengths.morphEnd);
    const stackDistance = gsap.utils.clamp(0, lengths.projectStep * stack.length,
      distance - lengths.stackStart);
    if (stackDistance !== lastStackDistance) paintStack(stackDistance);
    paintExpertise(distance);
    expertise.style.visibility = revealExpertise < .34 || revealProjects >= CARD_GROWN ? 'hidden' : 'visible';
    expertise.toggleAttribute('inert', revealExpertise < .86 || revealProjects > .15);
    project.style.visibility = revealProjects > 0 ? 'visible' : 'hidden';
    project.toggleAttribute('inert', revealProjects < PROJECTS_STOP - .02);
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
    resize.observe(title);
    abort.signal.addEventListener('abort', () => resize.disconnect(), { once: true });

    function goToScene(hash) {
      const target = document.getElementById(hash.slice(1));
      if (!target || (!expertise.contains(target) && target !== project)) return false;
      const to = target === project ? blend(lengths.projectStart, lengths.morphEnd, PROJECTS_STOP) : (lengths.expertiseEnd + lengths.projectStart) / 2;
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
    headings.title.tween?.kill();
    headings.link.tween?.kill();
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
    for (const prop of ['translate', 'width', 'height']) readingDot.style.removeProperty(prop);
    gsap.set(statementExtras, { clearProps: 'opacity' });
    for (const element of [...statementExtras, statement, expertise, title, card, ...caption, readingDot]) {
      element.style.removeProperty('opacity');
      element.style.removeProperty('visibility');
    }
    title.style.removeProperty('clip-path');
    card.classList.remove('v2-card-growing');
    card.style.removeProperty('transform');
    card.style.removeProperty('clip-path');
    card.style.removeProperty('--handoff-shade');
    image.style.removeProperty('opacity');
    panel.style.removeProperty('--v2-panel-entry');
    panel.style.removeProperty('opacity');
    for (const element of [projectsTitle, projectsLink]) {
      element.style.removeProperty('opacity');
      element.style.removeProperty('translate');
      element.style.removeProperty('visibility');
    }
    headline.style.removeProperty('--v2-title-entry');
    for (const element of [headline]) {
      element.style.removeProperty('transform');
      element.style.removeProperty('clip-path');
      element.style.removeProperty('opacity');
    }
    for (const element of [copy, ...rows]) {
      for (const prop of ['--v2-skills-support', '--v2-row-entry', '--v2-row-rise']) element.style.removeProperty(prop);
    }
    setDotScaleX(1);
    setDotScaleY(1);
  }

  return { track, readingDistance: () => lengths.reading, paintDot, sizeDot, init, destroy };
}

