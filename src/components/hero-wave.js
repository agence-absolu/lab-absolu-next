import { getFontEmbedCSS, toCanvas } from 'html-to-image';
import { portalWave } from './portal-wave';

// Surcouche WebGL du hero de homepage-v2 : pendant l'ouverture du cercle, les
// éléments choisis par immersive.js sont remplacés par une
// capture du hero, affichée dans un canvas où un shader les fait onduler au
// passage du front. Chaque élément n'est remplacé qu'au moment où l'onde
// l'atteint : d'ici là, c'est le vrai, survol et clic compris.
//
// La capture couvre tout le hero, fond, logo et canvas exclus : chaque élément
// y garde exactement sa place. Elle se fait au repos, une fois les polices
// chargées, et est refaite après un redimensionnement ou un changement de
// projet à la une. Sans WebGL ou si la capture échoue, rien ne change : les
// éléments restent simplement immobiles.

// Le logo garde sa boîte (vide) pour que l'intro reste à sa place sous lui.
const EXCLUDED = '.portal-dot, .hero-wave, canvas';
const keep = node => {
  const element = node instanceof Element ? node : node.parentElement;
  if (element?.parentElement?.closest('.hero-logo') || (element !== node && element?.matches('.hero-logo'))) return false;
  return !(node instanceof Element && node.matches(EXCLUDED));
};

// html-to-image réduit toute « font-size » (arrondi à l'entier inférieur, moins
// 0,1 px) : le texte capturé, plus étroit, se décalait au moment du
// remplacement. Le nom en majuscules, équivalent en CSS, échappe à ce test.
const styleProperties = () => [...getComputedStyle(document.documentElement)]
  .map(name => name === 'font-size' ? 'FONT-SIZE' : name);

const VERTEX = `
precision highp float;
attribute vec2 a_position;
uniform vec2 u_size;
varying vec2 v_position;
void main() {
  v_position = a_position;
  vec2 clip = a_position / u_size * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}`;

// Surface en relief, au même rythme que les billes du logo (restées à plat) :
// un creux puis une crête précèdent le cercle. La hauteur décale verticalement et les creux
// s'estompent dans le fond. Les éléments ne sont pas aspirés : l'onde
// s'aplatit simplement avant le contact.
// Le point affiché en p vient de q = p + hauteur(q), résolu par itérations
// (la pente reste inférieure à 1, donc elles convergent).
const FRAGMENT = `
precision highp float;
uniform sampler2D u_texture;
uniform vec2 u_size;
uniform vec4 u_box;
uniform vec2 u_origin;
uniform float u_radius;
uniform float u_reach;
uniform float u_strength;
uniform float u_height;
varying vec2 v_position;
float levelAt(vec2 point) {
  float approach = clamp(1.0 - (length(point - u_origin) - u_radius) / max(u_reach, 1.0), 0.0, 1.0);
  float settle = 1.0 - smoothstep(0.52, 0.95, approach);
  return -sin(approach * 12.566371) * min(1.0, approach * 3.0) * u_strength * settle;
}
// Au-dessus et au-dessous du cercle, l'onde avance dans le sens du décalage :
// elle écraserait les éléments au lieu de les faire onduler. On l'y réduit.
float heightAt(vec2 point) {
  vec2 offset = point - u_origin;
  float vertical = offset.y * offset.y / max(dot(offset, offset), 1.0);
  return u_height * (1.0 - 0.7 * vertical);
}
void main() {
  vec2 source = v_position;
  float level = 0.0;
  for (int i = 0; i < 6; i++) {
    level = levelAt(source);
    source.y = v_position.y + level * heightAt(source);
  }
  // Chaque élément est dessiné seul : on ne lit pas la capture hors de sa boîte.
  if (source.x < u_box.x || source.y < u_box.y || source.x > u_box.z || source.y > u_box.w) discard;
  vec2 uv = source / u_size;
  gl_FragColor = texture2D(u_texture, uv) * (1.0 + min(level, 0.0) * 0.3);
}`;

// Marge (px) autour de chaque boîte, pour ne pas rogner ses bords.
const BLEED = 1;

export function mountHeroWave({ hero, elements, origin }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'hero-wave';
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'absolute', inset: '0', zIndex: '2', width: '100%', height: '100%',
    pointerEvents: 'none', visibility: 'hidden',
  });
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false });
  if (!gl) return { update() {}, refresh() {}, destroy() {} };
  hero.append(canvas);

  const program = createProgram(gl, VERTEX, FRAGMENT);
  const location = name => gl.getUniformLocation(program, name);
  const uniforms = Object.fromEntries(['u_size', 'u_box', 'u_origin', 'u_radius', 'u_reach',
    'u_strength', 'u_height', 'u_texture'].map(name => [name, location(name)]));
  const buffer = gl.createBuffer();
  const position = gl.getAttribLocation(program, 'a_position');
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const items = elements.map(element => ({ element, box: null, contact: Infinity, hidden: false }));
  let shot = null;
  let texture = null;
  let fontEmbedCSS;
  let size = { width: 0, height: 0 };
  let center = { x: 0, y: 0, ratio: 1 };
  let radius = 0;
  let stale = true;
  let capturing = false;
  let requested = false;
  let captureTimer;
  let destroyed = false;
  const anyHidden = () => items.some(item => item.hidden);

  // Place de chaque élément dans le hero, transformations (survol) exclues.
  function layout() {
    return items.map(({ element }) => {
      let [x, y] = [0, 0];
      for (let node = element; node && node !== hero; node = node.offsetParent) {
        x += node.offsetLeft;
        y += node.offsetTop;
      }
      return [x, y, element.offsetWidth, element.offsetHeight].join();
    }).join(' ');
  }

  function measure() {
    const area = hero.getBoundingClientRect();
    size = { width: area.width, height: area.height };
    const density = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(size.width * density);
    canvas.height = Math.round(size.height * density);
    center = origin();
    for (const item of items) {
      const rects = [item.element, ...item.element.children]
        .map(element => element.getBoundingClientRect())
        .filter(rect => rect.width && rect.height);
      if (!rects.length) {
        item.box = null;
        item.contact = Infinity;
        continue;
      }
      const left = Math.min(...rects.map(rect => rect.left)) - area.left - BLEED;
      const top = Math.min(...rects.map(rect => rect.top)) - area.top - BLEED;
      const right = Math.max(...rects.map(rect => rect.right)) - area.left + BLEED;
      const bottom = Math.max(...rects.map(rect => rect.bottom)) - area.top + BLEED;
      item.box = [left, top, right, bottom];
      item.contact = Math.hypot(
        Math.max(left - center.x, 0, center.x - right),
        Math.max(top - center.y, 0, center.y - bottom),
      );
    }
  }

  async function capture() {
    if (destroyed) return;
    if (capturing) {
      requested = true;
      return;
    }
    const { width, height } = hero.getBoundingClientRect();
    // Les éléments déjà remplacés sont masqués, donc absents de la nouvelle
    // capture : on les reprend de la précédente, si elle a la même taille.
    const kept = items.filter(item => item.hidden);
    if (kept.length && (shot?.area.width !== width || shot.area.height !== height)) return;
    capturing = true;
    requested = false;
    const placed = layout();
    try {
      const pixelRatio = Math.min(devicePixelRatio || 1, 2);
      fontEmbedCSS ??= await getFontEmbedCSS(hero);
      const next = await toCanvas(hero, {
        pixelRatio, fontEmbedCSS, width, height,
        style: { background: 'none', position: 'relative', inset: 'auto', margin: '0', transform: 'none' },
        filter: keep,
        includeStyleProperties: styleProperties(),
      });
      // Un élément masqué ou rétabli entre-temps : capture incertaine, on garde
      // l'ancienne et on recommencera au repos.
      if (destroyed || items.some(item => item.hidden !== kept.includes(item))) return;
      const context = next.getContext('2d');
      context.setTransform(1, 0, 0, 1, 0, 0);
      const ratio = next.width / width;
      for (const { box } of kept) {
        const [x, y, right, bottom] = box.map(value => Math.round(value * ratio));
        const [left, top] = [Math.max(0, x), Math.max(0, y)];
        const w = Math.min(next.width, right) - left;
        const h = Math.min(next.height, bottom) - top;
        if (w > 0 && h > 0) context.drawImage(shot.canvas, left, top, w, h, left, top, w, h);
      }
      shot = { canvas: next, area: { width, height }, placed };
      gl.deleteTexture(texture);
      texture = upload(gl, next);
      stale = false;
      measure();
      // Capturé pendant un survol : à refaire une fois le pointeur parti.
      const hovered = items.find(item => item.element.matches(':hover'));
      hovered?.element.addEventListener('pointerleave', () => refreshCapture(500), { once: true });
      if (radius > 0) update(radius, true);
    } catch (error) {
      console.warn('Ondulation du hero indisponible :', error);
    } finally {
      capturing = false;
      if (requested) refreshCapture();
    }
  }

  function refreshCapture(delay = 80) {
    stale = true;
    clearTimeout(captureTimer);
    captureTimer = setTimeout(capture, delay);
  }

  // Remplace les éléments que l'onde touche, rend les autres à la page.
  function swap(limit) {
    const before = anyHidden();
    for (const item of items) {
      const hidden = item.contact < limit;
      if (item.hidden === hidden) continue;
      item.hidden = hidden;
      item.element.style.visibility = hidden ? 'hidden' : '';
    }
    const after = anyHidden();
    if (before === after) return;
    canvas.style.visibility = after ? 'visible' : 'hidden';
    // Retour au repos avec une capture périmée : à refaire.
    if (!after && stale) refreshCapture();
  }

  function render() {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    gl.uniform2f(uniforms.u_size, size.width, size.height);
    gl.uniform2f(uniforms.u_origin, center.x, center.y);
    gl.uniform1f(uniforms.u_radius, radius);
    const wave = portalWave(radius, center.ratio);
    // Relief adouci par rapport aux billes : textes et photo restent lisibles.
    const height = wave.height * .6;
    gl.uniform1f(uniforms.u_reach, wave.reach);
    gl.uniform1f(uniforms.u_strength, wave.strength);
    gl.uniform1f(uniforms.u_height, height);
    gl.uniform1i(uniforms.u_texture, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const pad = height + 4;  // débordement possible du contenu ondulé
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    for (const { box, hidden } of items) {
      if (!hidden || !box) continue;
      // Quadrilatère agrandi : le contenu ondulé peut déborder de sa boîte.
      const [left, top, right, bottom] = [box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad];
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        left, top, right, top, left, bottom,
        left, bottom, right, top, right, bottom,
      ]), gl.DYNAMIC_DRAW);
      gl.uniform4f(uniforms.u_box, ...box);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  }

  function update(nextRadius, force = false) {
    if (!force && nextRadius === radius) return;
    radius = nextRadius;
    if (!texture || radius <= 0) {
      swap(-Infinity);
      return;
    }
    const limit = radius + portalWave(radius, center.ratio).reach;
    // Au premier contact, un élément a bougé depuis la capture sans que le hero
    // change de taille : le remplacer le ferait sauter à son ancienne place. Il
    // reste affiché tel quel jusqu'à la nouvelle capture.
    if (!anyHidden() && items.some(item => item.contact < limit) && layout() !== shot.placed) {
      if (!capturing) refreshCapture(0);
      return;
    }
    swap(limit);
    if (anyHidden()) render();
  }

  const resize = new ResizeObserver(() => {
    measure();
    update(radius, true);
    refreshCapture();
  });
  resize.observe(hero);
  // Changement de projet à la une : la carte visible n'est plus celle capturée.
  const slides = new MutationObserver(() => refreshCapture());
  for (const { element } of items) slides.observe(element, { attributes: true, attributeFilter: ['hidden'], subtree: true });

  document.fonts.ready.then(() => {
    const idle = window.requestIdleCallback ?? (callback => setTimeout(callback, 200));
    idle(() => capture());
  });

  return {
    update,
    refresh() {
      measure();
      update(radius, true);
    },
    destroy() {
      destroyed = true;
      clearTimeout(captureTimer);
      resize.disconnect();
      slides.disconnect();
      swap(-Infinity);
      gl.deleteTexture(texture);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.remove();
    },
  };
}

function createProgram(gl, vertexSource, fragmentSource) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

function upload(gl, source) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  return texture;
}
