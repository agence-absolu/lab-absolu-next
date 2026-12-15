import { getFontEmbedCSS, toCanvas } from 'html-to-image';

// Surcouche WebGL du hero de homepage-v2 : pendant l'ouverture du cercle, les
// éléments autour du logo (le rail est hors du hero) sont remplacés par une
// capture du hero, affichée dans un canvas où un shader les fait onduler au
// passage du front. Hors de l'ouverture, ce sont les vrais éléments.
//
// La capture couvre tout le hero, fond, logo et canvas exclus : chaque élément
// y garde exactement sa place, débordements compris (onglet, pictogrammes).
// Elle se fait au repos (cercle fermé), une fois les polices chargées, et est
// refaite après un redimensionnement. Sans WebGL ou si la capture échoue, rien
// ne change : les éléments restent simplement immobiles.

// Le logo garde sa boîte (vide) pour que l'intro reste à sa place sous lui.
const EXCLUDED = '.portal-dot, .hero-wave, canvas';
const keep = node => {
  const element = node instanceof Element ? node : node.parentElement;
  if (element?.parentElement?.closest('.hero-logo') || (element !== node && element?.matches('.hero-logo'))) return false;
  return !(node instanceof Element && node.matches(EXCLUDED));
};

const VERTEX = `
attribute vec2 a_position;
uniform vec2 u_size;
varying vec2 v_position;
void main() {
  v_position = a_position;
  vec2 clip = a_position / u_size * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}`;

// Pour chaque pixel, on lit la capture un peu plus près ou plus loin du centre
// du cercle : une ride qui précède le front (u_lead), plus étalée devant que
// derrière, pour que les éléments ondulent avant d'être atteints.
const FRAGMENT = `
precision highp float;
uniform sampler2D u_texture;
uniform vec4 u_rect;
uniform vec2 u_origin;
uniform float u_radius;
uniform float u_amplitude;
uniform float u_width;
uniform float u_wavelength;
uniform float u_lead;
varying vec2 v_position;
void main() {
  vec2 offset = v_position - u_origin;
  float distance = length(offset);
  vec2 direction = distance > 0.0 ? offset / distance : vec2(0.0);
  float front = distance - u_radius - u_lead;
  float width = front > 0.0 ? u_width * 1.8 : u_width;
  float envelope = exp(-(front * front) / (width * width));
  float displacement = u_amplitude * envelope * sin(front / u_wavelength);
  vec2 uv = (v_position - direction * displacement - u_rect.xy) / u_rect.zw;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) discard;
  gl_FragColor = texture2D(u_texture, uv);
}`;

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
  const uniforms = Object.fromEntries(['u_size', 'u_rect', 'u_origin', 'u_radius', 'u_amplitude',
    'u_width', 'u_wavelength', 'u_lead', 'u_texture'].map(name => [name, location(name)]));
  const buffer = gl.createBuffer();
  const position = gl.getAttribLocation(program, 'a_position');
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  let layers = [];
  let size = { width: 0, height: 0 };
  let center = { x: 0, y: 0 };
  let radius = 0;
  let swapped = false;
  let stale = true;
  let capturing = false;
  let destroyed = false;

  function measure() {
    const box = hero.getBoundingClientRect();
    size = { width: box.width, height: box.height };
    const density = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(size.width * density);
    canvas.height = Math.round(size.height * density);
    center = origin();
    for (const layer of layers) {
      const rect = layer.element.getBoundingClientRect();
      layer.rect = [rect.left - box.left, rect.top - box.top, rect.width, rect.height];
    }
  }

  async function capture() {
    if (capturing || swapped || destroyed) return;
    capturing = true;
    try {
      const pixelRatio = Math.min(devicePixelRatio || 1, 2);
      const fontEmbedCSS = await getFontEmbedCSS(hero);
      const { width, height } = hero.getBoundingClientRect();
      const shot = await toCanvas(hero, {
        pixelRatio, fontEmbedCSS, width, height,
        style: { background: 'none', position: 'relative', inset: 'auto', margin: '0', transform: 'none' },
        filter: keep,
      });
      if (destroyed) return;
      for (const layer of layers) gl.deleteTexture(layer.texture);
      layers = [{ element: hero, texture: upload(gl, shot) }];
      stale = false;
      measure();
      if (radius > 0) update(radius, true);
    } catch (error) {
      console.warn('Ondulation du hero indisponible :', error);
    } finally {
      capturing = false;
    }
  }

  function swap(on) {
    if (swapped === on) return;
    swapped = on;
    canvas.style.visibility = on ? 'visible' : 'hidden';
    for (const element of elements) element.style.visibility = on ? 'hidden' : '';
    // Retour au repos après un redimensionnement : captures à refaire.
    if (!on && stale) capture();
  }

  function render() {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    gl.uniform2f(uniforms.u_size, size.width, size.height);
    gl.uniform2f(uniforms.u_origin, center.x, center.y);
    gl.uniform1f(uniforms.u_radius, radius);
    // La ride naît avec le cercle, puis s'élargit à mesure qu'il grandit.
    const amplitude = 24 * Math.min(1, radius / 120);
    gl.uniform1f(uniforms.u_amplitude, amplitude);
    gl.uniform1f(uniforms.u_width, 60 + radius * .08);
    gl.uniform1f(uniforms.u_wavelength, 18);
    gl.uniform1f(uniforms.u_lead, 70 + radius * .2);
    gl.uniform1i(uniforms.u_texture, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const pad = amplitude + 4;  // débordement possible du contenu ondulé
    for (const { rect: [x, y, w, h], texture } of layers) {
      // Quadrilatère agrandi : le contenu ondulé peut déborder de sa boîte.
      const left = x - pad, top = y - pad, right = x + w + pad, bottom = y + h + pad;
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        left, top, right, top, left, bottom,
        left, bottom, right, top, right, bottom,
      ]), gl.DYNAMIC_DRAW);
      gl.uniform4f(uniforms.u_rect, x, y, w, h);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  }

  function update(nextRadius, force = false) {
    if (!force && nextRadius === radius) return;
    radius = nextRadius;
    if (!layers.length || radius <= 0) {
      swap(false);
      return;
    }
    swap(true);
    render();
  }

  const resize = new ResizeObserver(() => {
    stale = true;
    measure();
    if (swapped) render();
    else capture();
  });
  resize.observe(hero);

  document.fonts.ready.then(() => {
    const idle = window.requestIdleCallback ?? (callback => setTimeout(callback, 200));
    idle(() => capture());
  });

  return {
    update,
    refresh() {
      measure();
      if (swapped) render();
    },
    destroy() {
      destroyed = true;
      resize.disconnect();
      swap(false);
      for (const layer of layers) gl.deleteTexture(layer.texture);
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
