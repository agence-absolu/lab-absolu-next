const cloudFigure = document.querySelector<HTMLElement>('.cloud');
const cloudCanvas = cloudFigure?.querySelector('canvas');
const stage = document.querySelector<HTMLElement>('.hero')!;
const context = cloudCanvas?.getContext('2d');
const figma = cloudFigure?.hasAttribute('data-figma');
const width = figma ? 616 : 48;
const height = figma ? 598.4 : 34;
const motion = matchMedia('(prefers-reduced-motion: no-preference)');

if (context && cloudFigure && cloudCanvas) {
  const figure = cloudFigure;
  const canvas = cloudCanvas;
  const shape = new Path2D('M23.3987 27.6825H10.7121L8.6809 33.6185H0L12.3008 0H21.8895L34.1903 33.6185H25.4299L23.3987 27.6825ZM21.2654 21.3538L17.0554 9.04422L12.8908 21.3538H21.2654Z');
  shape.arc(42.5, 29.5, 4.3, 0, Math.PI * 2);
  const points: { x: number; y: number; dx: number; dy: number; vx: number; vy: number }[] = [];
  if (figma) {
    for (const circle of figure.querySelectorAll('circle')) {
      points.push({ x: circle.cx.baseVal.value, y: circle.cy.baseVal.value, dx: 0, dy: 0, vx: 0, vy: 0 });
    }
  } else for (let y = .37; y < 34; y += .72) {
    for (let x = .37; x < 48; x += .72) {
      if (context.isPointInPath(shape, x, y, 'evenodd')) points.push({ x, y, dx: 0, dy: 0, vx: 0, vy: 0 });
    }
  }

  let focus: { x: number; y: number } | null = null;
  let frame = 0;
  let drawn = false;
  function paint() {
    if (!context) return;
    frame = 0;
    context.clearRect(0, 0, canvas.width, canvas.height);
    const scale = canvas.width / width;
    context.fillStyle = figma ? '#3e78ff' : '#171717';
    context.beginPath();
    let moving = false;
    for (const point of points) {
      let targetX = 0;
      let targetY = 0;
      if (focus && motion.matches) {
        const x = point.x - focus.x;
        const y = point.y - focus.y;
        const distance = Math.hypot(x, y);
        const range = figma ? 110 : 6.1;
        if (distance < range) {
          const force = (1 - distance / range) ** 2 * (figma ? 58 : 3.6);
          targetX = distance > .01 ? x / distance * force : force;
          targetY = distance > .01 ? y / distance * force : 0;
        }
      }
      point.vx = (point.vx + (targetX - point.dx) * .17) * .71;
      point.vy = (point.vy + (targetY - point.dy) * .17) * .71;
      point.dx += point.vx;
      point.dy += point.vy;
      if (Math.abs(point.vx) + Math.abs(point.vy) + Math.abs(targetX - point.dx) + Math.abs(targetY - point.dy) > .005) {
        moving = true;
      } else {
        point.dx = targetX;
        point.dy = targetY;
        point.vx = point.vy = 0;
      }
      const x = (point.x + point.dx) * scale;
      const y = (point.y + point.dy) * scale;
      const radius = (figma ? 9.87 : .188) * scale;
      context.moveTo(x + radius, y);
      context.arc(x, y, radius, 0, Math.PI * 2);
    }
    context.fill();
    if (!drawn) {
      figure.dataset.ready = '';
      drawn = true;
    }
    if (moving) frame = requestAnimationFrame(paint);
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(paint);
  }
  function reset() {
    focus = null;
    schedule();
  }
  function locate(event: PointerEvent) {
    if (!motion.matches) return;
    const rect = figure.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * width;
    const y = (event.clientY - rect.top) / rect.height * height;
    if (x < 0 || x > width || y < 0 || y > height) reset();
    else {
      focus = { x, y };
      schedule();
    }
  }
  function resize() {
    const rect = figure.getBoundingClientRect();
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = Math.max(1, Math.round(rect.width * ratio));
    canvas.height = Math.max(1, Math.round(rect.height * ratio));
    reset();
  }

  stage.addEventListener('pointermove', locate, { passive: true });
  stage.addEventListener('pointerdown', event => { if (event.pointerType === 'touch') locate(event); }, { passive: true });
  stage.addEventListener('pointerleave', reset);
  stage.addEventListener('pointercancel', reset);
  stage.addEventListener('pointerup', event => { if (event.pointerType !== 'mouse') reset(); });
  motion.addEventListener('change', () => {
    if (!motion.matches) for (const point of points) point.dx = point.dy = point.vx = point.vy = 0;
    reset();
  });
  new ResizeObserver(resize).observe(figure);
  resize();
}

const heading = document.querySelector<HTMLElement>('.statement-text')!;
const words = [...heading.querySelectorAll<HTMLElement>('[data-word]')];
let readingFrame = 0;
function colorWords() {
  readingFrame = 0;
  const top = heading.getBoundingClientRect().top;
  const statement = heading.closest('.statement')!;
  const bounds = figma ? statement.getBoundingClientRect() : null;
  const position = bounds
    ? (innerHeight * .86 - bounds.top) / (bounds.height + innerHeight * .28)
    : (innerHeight * .85 - top) / (innerHeight * .53);
  const progress = motion.matches ? Math.max(0, Math.min(1, position)) : 1;
  for (const [index, word] of words.entries()) {
    const intensity = Math.min(1, Math.max(0, (progress * (words.length + 2) - index) / 2));
    const shade = document.body.classList.contains("logo-billes-page") ? Math.round(105 - 88 * intensity) : Math.round(116 + 128 * intensity);
    word.style.color = `rgb(${shade} ${shade} ${shade})`;
  }
}
function queueReading() {
  if (!readingFrame) readingFrame = requestAnimationFrame(colorWords);
}
window.addEventListener('scroll', queueReading, { passive: true });
window.addEventListener('resize', queueReading, { passive: true });
motion.addEventListener('change', queueReading);
colorWords();

const links = [...document.querySelectorAll<HTMLButtonElement>('[data-case]')];
const previews = [...document.querySelectorAll<HTMLElement>('[data-preview]')];
let current = 0;
function showProject(index: number, scrollToDetail = true) {
  if (current === index) return;
  links[current].setAttribute('aria-pressed', 'false');
  previews[current].hidden = true;
  current = index;
  links[current].setAttribute('aria-pressed', 'true');
  previews[current].hidden = false;
  if (scrollToDetail && matchMedia('(max-width: 550px)').matches) {
    previews[current].scrollIntoView({ block: 'nearest', behavior: motion.matches ? 'smooth' : 'instant' });
  }
}
links.forEach((link, index) => link.addEventListener('click', () => showProject(index)));

const projectTriggers = document.querySelectorAll<HTMLElement>('[data-feature-case], [data-menu-case]');
projectTriggers.forEach(trigger => trigger.addEventListener('click', () => { 
  showProject(Number(trigger.dataset.featureCase ?? trigger.dataset.menuCase), false);
}));

function expandExpertise() {
  const target = document.getElementById(location.hash.slice(1));
  if (target instanceof HTMLDetailsElement) target.open = true;
}
window.addEventListener('hashchange', expandExpertise);
expandExpertise();



