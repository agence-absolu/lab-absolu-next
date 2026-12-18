// Logo Absolu en matières, repris de la démo « slogo » du lab
// (https://lab.agence-absolu.com/slogo/) : sans gonflement d'ouverture, sans mélange
// des matières ni panneau de réglage. Joué dans le hero par homepage-v2-slogo.js.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildLetters, logoSize } from './logo.js';
import { Heap, deform } from './physics.js';
import { AO_SPHERES, MATERIALS, createMaterial, createShadowMaterial, letterUniforms } from './materials.js';

const MAX_SHELLS = 48;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Pseudo-aléatoire déterministe : le même amas à chaque visite.
function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/**
 * Prépare la scène dans `canvas` ; `stage` est l'élément qui le contient et
 * suit le pointeur. `frame()`, si fourni, rend la zone (px, relative au canevas)
 * où poser le mot au repos : le canevas peut alors couvrir plus large (tout le
 * hero) sans que le mot y soit centré ni agrandi. `grid()`, si fourni, rend la
 * grille du fond en px ({ cell, lines: [x, y], dots: [x, y] }) : celle du hero
 * sur mobile n'est pas en vw.
 */
export function mountSlogo(stage, canvas, { frame, grid } = {}) {
  // ---------------------------------------------------------------- scène

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  // Au moins 1,5 pixel de calcul par point, comme Squish : sur un écran
  // standard, l'image est calculée plus fine puis réduite (contours lissés,
  // poils moins pixellisés). Au plus 2, pour la performance.
  // Écran tactile (téléphone, tablette) : pas de survol, carte graphique plus
  // modeste. Gestes et rendu y sont adaptés (voir TOUCH plus bas).
  const TOUCH = matchMedia('(hover: none) and (pointer: coarse)').matches;

  // Densité fixe de 1,5 pixel par point : compromis entre netteté et fluidité.
  const MAX_RATIO = TOUCH ? 1 : 1.5; // tactile : version allégée
  renderer.setPixelRatio(MAX_RATIO);
  // Tone mapping neutre (Khronos PBR Neutral), comme Squish : ACES ternissait
  // et décalait les couleurs vives (roses délavés, orange brun).
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.9;

  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);

  const key = new THREE.DirectionalLight('#fff4e8', 2.2);
  // Direction du soleil de Squish (−0,5 ; 0,82 ; 0,55) : plus haute que
  // l'ancienne (−3, 4, 5), presque dans l'axe de la caméra, qui cachait les
  // ombres portées derrière les lettres qui les projettent.
  key.position.set(-0.5, 0.82, 0.55).multiplyScalar(8);
  // Ombres portées entre les lettres, comme dans Squish (intensité 0,65) :
  // elles font lire l'empilement de l'amas. Pas de sol : seules les lettres
  // en reçoivent.
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  key.castShadow = true;
  key.shadow.mapSize.setScalar(TOUCH ? 1024 : 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.025;
  Object.assign(key.shadow.camera, { left: -3.6, right: 3.6, top: 3.6, bottom: -3.6, near: 1, far: 16 });
  const rim = new THREE.DirectionalLight('#cfe0ff', 1.4);
  rim.position.set(4, -1, -3);
  // Positions de base : les lumières tournent avec la vue (voir step).
  key.userData.base = key.position.clone();
  rim.userData.base = rim.position.clone();
  scene.add(key, rim, new THREE.HemisphereLight('#ffffff', '#404050', 0.5));

  // Fond : bleu Absolu et grille du hero de la home (même motif que le CSS de
  // .logo-billes-page .hero, cellule de 6,6667vw). Dessiné dans la scène, et
  // pas seulement en CSS, pour que le plastique translucide le réfracte.
  const backdropUniforms = {
    uSize: { value: new THREE.Vector2(1, 1) },
    uGlow: { value: 0 },
    uShade: { value: 0 },
    uGlowCenter: { value: new THREE.Vector2(0.5, 0.42) }, // centre du halo (0–1, y vers le bas)
    uCell: { value: 1 }, // côté d'une cellule de la grille, px
    uLines: { value: new THREE.Vector2() }, // décalage des lignes verticales (x) et horizontales (y)
    uDots: { value: new THREE.Vector2() }, // décalage des points
  };
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: backdropUniforms,
      depthWrite: false,
      depthTest: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform vec2 uSize; // taille CSS du canevas, en px
        uniform float uGlow; // halo lumineux derrière l'amas
        uniform float uShade; // assombrissement du bas
        uniform vec2 uGlowCenter; // centre du halo, y vers le bas
        uniform float uCell;
        uniform vec2 uLines;
        uniform vec2 uDots;
        varying vec2 vUv;
        void main() {
          vec2 px = vec2(vUv.x, 1.0 - vUv.y) * uSize; // repère CSS, y vers le bas
          float cell = uCell;
          vec3 col = vec3(0.243, 0.471, 1.0);
          // Lignes de 1px.
          vec2 l = mod(px - uLines, cell);
          float line = max(step(l.x, 1.0), step(l.y, 1.0));
          col = mix(col, vec3(1.0), line * 0.067);
          // Points : radial-gradient(circle, #14234740 .8px, transparent 1.4px).
          vec2 d = mod(px - uDots, cell) - cell * 0.5;
          float dotMask = 1.0 - smoothstep(0.8, 1.4, length(d));
          col = mix(col, vec3(0.078, 0.137, 0.278), dotMask * 0.25);
          // Motif composé en sRGB comme le CSS, puis passé en linéaire : la
          // sortie le reconvertit, et la passe de transmission le lit tel quel.
          col = mix(col / 12.92, pow((col + 0.055) / 1.055, vec3(2.4)), step(0.04045, col));
          // Halo lumineux, d'après Squish : le fond s'éclaire en douceur
          // derrière l'amas (un peu au-dessus du centre) et s'assombrit vers
          // le bas. Calculé en linéaire, comme la lumière.
          vec2 q = vec2((vUv.x - uGlowCenter.x) * uSize.x / uSize.y, (1.0 - vUv.y) - uGlowCenter.y);
          col *= mix(1.0 - uShade, 1.0, smoothstep(1.05, 0.0, 1.0 - vUv.y));
          col *= 1.0 + exp(-dot(q, q) * 1.1) * uGlow;
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -1;
  scene.add(backdrop);

  // Finition de l'image, d'après Squish : vignettage (coins assombris) et
  // grain animé, sur toute l'image, fond compris. Rendu en dernier, par-dessus
  // la scène, avec un mélange « dst × alpha + src » : alpha porte le
  // vignettage, src le grain. L'image est déjà encodée en sRGB à ce stade :
  // le vignettage, multiplicatif en linéaire chez Squish, est converti.
  const finishUniforms = { uVignette: { value: 0.35 }, uGrain: { value: 0.012 }, uTime: { value: 0 } };
  const finish = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: finishUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uVignette;
        uniform float uGrain;
        uniform float uTime;
        varying vec2 vUv;
        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
        }
        void main() {
          vec2 d = vUv - 0.5;
          float keep = 1.0 - clamp(uVignette * dot(d, d) * 1.4, 0.0, 0.5);
          float n = hash(gl_FragCoord.xy + fract(uTime) * 61.0);
          // Grain centré : la moitié de son amplitude est retirée par alpha.
          gl_FragColor = vec4(vec3(n * uGrain), pow(keep, 1.0 / 2.2) * (1.0 - uGrain * 0.5));
        }
      `,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.SrcAlphaFactor,
      blendEquation: THREE.AddEquation,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      toneMapped: false,
    }),
  );
  finish.frustumCulled = false;
  finish.renderOrder = 1000;
  scene.add(finish);

  // ---------------------------------------------------------------- lettres

  // Forme des lettres (unités SVG).
  const shape = {
    depth: 46,
    corner: 22,
    puff: 7,
    step: 7,
    // Le l, en plastique dur : coins de la silhouette arrondis, dessus moins
    // bombé et arêtes un peu plus vives, pour quitter l'aspect « bouée ».
    letters: { 4: { round: 20, puff: 2, corner: 16 } },
  };
  const letters = buildLetters(shape);
  const bounds = logoSize(letters);
  const random = rng(7);

  // ---------------------------------------------------------------- occlusion

  // Occlusion ambiante : chaque lettre est résumée par quelques grosses
  // sphères (regroupement de ses sphères de collision), passées au shader en
  // repère vue. Voir uAoS dans materials.js.
  const AO_PER_LETTER = AO_SPHERES / 8 >= letters.length ? 8 : Math.floor(AO_SPHERES / letters.length);
  const ao = {
    spheres: { value: Array.from({ length: AO_SPHERES }, () => new THREE.Vector4(0, 0, 0, 0)) },
    settings: { value: new THREE.Vector2(0.8, 0.45) },
  };

  /** Sphères grossières d'une lettre : échantillonnage des plus éloignés, puis moyenne. */
  function makeAoSpheres(l) {
    const pts = l.proxies;
    const centers = [pts[0].p.clone()];
    while (centers.length < AO_PER_LETTER) {
      let far = null;
      let farD = -1;
      for (const pr of pts) {
        const d = Math.min(...centers.map((c) => c.distanceToSquared(pr.p)));
        if (d > farD) {
          farD = d;
          far = pr.p;
        }
      }
      centers.push(far.clone());
    }
    const groups = centers.map(() => []);
    for (const pr of pts) {
      let best = 0;
      centers.forEach((c, i) => {
        if (c.distanceToSquared(pr.p) < centers[best].distanceToSquared(pr.p)) best = i;
      });
      groups[best].push(pr);
    }
    return groups
      .filter((g) => g.length)
      .map((g) => {
        const c = g.reduce((s, pr) => s.add(pr.p), new THREE.Vector3()).divideScalar(g.length);
        const spread = g.reduce((s, pr) => s + pr.p.distanceTo(c), 0) / g.length;
        const r = g.reduce((s, pr) => s + pr.r, 0) / g.length;
        return { c, r: spread * 0.8 + r };
      });
  }

  const aoW = new THREE.Vector3();
  /** Sphères en repère vue, pour la pose et la déformation courantes. */
  function updateAo() {
    camera.updateMatrixWorld();
    const list = ao.spheres.value;
    let k = 0;
    for (const l of letters) {
      const start = k;
      l.mesh.updateMatrixWorld();
      for (const s of l.aoSpheres) {
        if (k >= list.length) break;
        deform(aoW, s.c, l.uniforms).applyMatrix4(l.mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
        list[k++].set(aoW.x, aoW.y, aoW.z, s.r * l.mesh.scale.x);
      }
      l.uniforms.uAoSkip.value.set(start, k);
    }
    for (; k < list.length; k++) list[k].w = 0;
    ao.settings.value.set(tuning.ao, tuning.aoRange);
  }

  const heap = new THREE.Group();
  scene.add(heap);

  for (const l of letters) {
    l.uniforms = letterUniforms();
    // Occlusion ambiante : tableau de sphères et réglages communs à toutes les lettres.
    l.uniforms.uAoS = ao.spheres;
    l.uniforms.uAo = ao.settings;
    l.materials = {};
    l.mesh = new THREE.InstancedMesh(l.geometry, undefined, MAX_SHELLS + 1);
    l.mesh.frustumCulled = false;
    l.mesh.castShadow = true;
    l.mesh.receiveShadow = true;
    l.mesh.customDepthMaterial = createShadowMaterial(l.uniforms);
    heap.add(l.mesh);
    // Ailettes des matières à poils, enfant du maillage (même pose).
    l.fins = new THREE.Mesh(makeFins(l.geometry));
    l.fins.frustumCulled = false;
    l.fins.receiveShadow = true;
    l.fins.visible = false;
    l.finMaterials = {};
    l.mesh.add(l.fins);

    // Pose de départ dans l'amas (la physique la desserre ensuite). La
    // déformation, elle, n'est pas figée : voir writhe().
    l.tangled = {
      position: new THREE.Vector3((random() - 0.5) * 2.2, (random() - 0.5) * 1.3, (random() - 0.5) * 0.8),
      // Rotations modérées hors du plan : les lettres restent lisibles, de face ou de trois quarts.
      rotation: new THREE.Euler((random() - 0.5) * 1.6, (random() - 0.5) * 1.8, (random() - 0.5) * Math.PI * 2),
    };
    l.phase = random() * Math.PI * 2;
    // Fréquences propres de la lettre : chacune se tortille à son rythme.
    l.freq = Array.from({ length: 8 }, () => 0.6 + random() * 0.9);
    // Ressort de la lettre : p = 0 au repos, 1 dans l'amas ; il dépasse.
    l.p = 0;
    l.v = 0;
    l.delay = 0;
    l.prev = new THREE.Vector3().copy(l.rest);
    l.velocity = new THREE.Vector3();
    l.drift = new THREE.Vector3();
    // Ressorts de la mollesse : une bosse par autre lettre, plus la pression du curseur.
    l.dents = letters.map(() => ({ d: 0, v: 0 }));
    // Traînée du curseur : déplacement local de la matière sous le geste et
    // sa vitesse, point d'appui local.
    l.smear = new THREE.Vector3();
    l.smearV = new THREE.Vector3();
    l.smearTarget = new THREE.Vector3();
    l.smearAt = null;
    // Saisie : étirement local de la matière et sa vitesse.
    l.grab = new THREE.Vector3();
    l.grabV = new THREE.Vector3();
    l.grabTarget = new THREE.Vector3();
    l.stretch = { d: 0, v: 0 };
    l.stretchDir = new THREE.Vector3(1, 0, 0);
    l.flex = { d: 0, v: 0 };
    // Changement de couleur : gonflement de la lettre.
    l.pop = { d: 0, v: 0 };
    // Couleur : décalage de teinte, en fondu d'une valeur à l'autre.
    l.hue = { from: 0, to: 0, start: -1 };
    l.recolorAt = null;
    l.flexSign = random() < 0.5 ? -1 : 1;
  }

  function spring(s, target, dt) {
    const k = tuning.softStiffness;
    const c = reducedMotion ? 2 * Math.sqrt(k) : tuning.softDamping;
    // Sous-pas : la matière est raide (retour rapide), un seul pas
    // d'Euler par image deviendrait instable.
    const h = Math.min(dt, 0.05) / 3;
    for (let i = 0; i < 3; i++) {
      s.v += (k * (target - s.d) - c * s.v) * h;
      s.d += s.v * h;
    }
  }

  const physics = new Heap(letters);
  for (const l of letters) l.aoSpheres = makeAoSpheres(l);

  // Une matière par lettre : A fourrure, b velours côtelé,
  // s bulle de savon, o nacre, l plastique dur orange, u mousse.
  const MATERIAL_ORDER = ['fur', 'corduroy', 'bubble', 'pearl', 'hardPlastic', 'moss'];

  /**
   * Ailettes : un quadrilatère par arête du maillage, de la surface (aFin = 0)
   * à la pointe des poils (aFin = 1). Les deux rangées partagent la position
   * de repos ; le shader les écarte le long de la normale déformée, comme les
   * coques.
   */
  function makeFins(geometry) {
    const pos = geometry.attributes.position;
    const nor = geometry.attributes.normal;
    const logo = geometry.attributes.aLogo;
    const idx = geometry.index.array;
    const seen = new Set();
    const edges = [];
    for (let t = 0; t < idx.length; t += 3) {
      for (let e = 0; e < 3; e++) {
        const a = idx[t + e];
        const b = idx[t + ((e + 1) % 3)];
        const key = a < b ? a * 1e6 + b : b * 1e6 + a;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push(a, b);
      }
    }
    const n = edges.length / 2;
    const P = new Float32Array(n * 12);
    const N = new Float32Array(n * 12);
    const E = new Float32Array(n * 12);
    const L = new Float32Array(n * 8);
    const F = new Float32Array(n * 4);
    const I = new Uint32Array(n * 6);
    const pa = new THREE.Vector3();
    const pb = new THREE.Vector3();
    for (let k = 0; k < n; k++) {
      const a = edges[k * 2];
      const b = edges[k * 2 + 1];
      pa.fromBufferAttribute(pos, a);
      pb.fromBufferAttribute(pos, b);
      const dir = pb.clone().sub(pa).normalize();
      [a, b, b, a].forEach((v, j) => {
        const o = k * 4 + j;
        P.set([pos.getX(v), pos.getY(v), pos.getZ(v)], o * 3);
        N.set([nor.getX(v), nor.getY(v), nor.getZ(v)], o * 3);
        E.set([dir.x, dir.y, dir.z], o * 3);
        L.set([logo.getX(v), logo.getY(v)], o * 2);
        F[o] = j < 2 ? 0 : 1;
      });
      I.set([k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3], k * 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    g.setAttribute('aEdge', new THREE.BufferAttribute(E, 3));
    g.setAttribute('aLogo', new THREE.BufferAttribute(L, 2));
    g.setAttribute('aFin', new THREE.BufferAttribute(F, 1));
    g.setIndex(new THREE.BufferAttribute(I, 1));
    return g;
  }

  /** Recopie sur une lettre les réglages de coques de sa matière. */
  function applyShells(l) {
    const def = MATERIALS[l.key];
    // Tactile : 60 % des couches de poils (même longueur, poils un peu moins fournis).
    const shells = Math.min(TOUCH ? Math.round(def.shells * 0.6) : def.shells, MAX_SHELLS);
    l.mesh.count = shells + 1;
    l.uniforms.uShells.value = shells;
    l.uniforms.uFurLen.value = def.furLen || 0;
    l.uniforms.uDensity.value = def.density || 100;
  }

  function setLetterMaterial(l, key) {
    l.key = key;
    l.materials[key] ??= createMaterial(key, l.uniforms);
    l.mesh.material = l.materials[key];
    const def = MATERIALS[key];
    l.fins.visible = !!(def.fins && def.shells);
    if (l.fins.visible) l.fins.material = l.finMaterials[key] ??= createMaterial(key, l.uniforms, true);
    applyShells(l);
    // Les poils comptent un peu dans le volume, mais se tassent au contact :
    // seul un quart de leur longueur compte.
    l.extra = MATERIALS[key].shells ? (MATERIALS[key].furLen || 0) * 0.25 : 0;
  }

  /**
   * Changement de couleurs au clic, en vague façon Squish : chaque lettre garde
   * sa matière et prend une autre teinte (décalée d'au moins 60°), en fondu,
   * avec un petit gonflement.
   */
  function recolor(origin) {
    letters.forEach((l, i) => {
      l.recolorAt = time + Math.abs(i - origin) * tuning.paintStagger;
      const turn = (Math.PI / 3) * (1 + Math.random() * 4);
      l.nextHue = (hueOf(l) + turn) % (Math.PI * 2);
    });
  }

  function hueOf(l) {
    const t = THREE.MathUtils.clamp((time - l.hue.start) / tuning.colorFade, 0, 1);
    const e = t * t * (3 - 2 * t);
    return l.hue.from + (l.hue.to - l.hue.from) * e;
  }

  letters.forEach((l, i) => setLetterMaterial(l, MATERIAL_ORDER[i]));

  // ---------------------------------------------------------------- survol

  const pointer = new THREE.Vector2(); // NDC
  const pointerWorld = new THREE.Vector3(99, 99, 0);
  const raycaster = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  let tangled = false;

  // Réglages de l'animation.
  const tuning = {
    tangleStiffness: 32,
    tangleDamping: 6.5,
    untangleStiffness: 55,
    untangleDamping: 10, // retour presque sans rebond
    stagger: 0.09,
    laneDepth: 0.35, // écart en profondeur entre lettres voisines pendant le trajet
    laneStiffness: 150,
    growDistance: 0.6, // distance à sa place à partir de laquelle la lettre a sa taille d'amas
    growTime: 0.6, // durée minimale de la croissance (s), et de la fin de croissance sur place
    homeStiffness: 70, // ressort qui ramène chaque lettre à sa place dans le logo, au retour
    jiggle: 0, // ondulation de surface au dénouement : ses ondes serrées froissaient les lettres
    follow: 0.12,
    sway: 1,
    // Physique de l'amas
    // Déformation libre
    writhe: 0.5,
    writheSpeed: 0.6,
    twist: 1.3,
    wave: 0.05,
    heapScale: 1.5, // les lettres grossissent en rejoignant l'amas
    gravity: 9, // attraction constante vers le centre de l'amas, comme dans Squish
    leash: 0.7, // rayon (× taille dans l'amas) au-delà duquel une lettre est ramenée
    leashStiffness: 120,
    leashDamping: 25,
    gather: 5, // rappel (plus faible) vers la place tournante de chaque lettre
    spread: 0.45, // places des lettres dans l'amas (part de la pose de départ)
    orbit: 0.18, // rotation des places : l'amas se redistribue
    lockRatio: 0.32, // en deçà (distance des centres / tailles), les lettres sont imbriquées
    lockTime: 4, // s imbriquées avant de se libérer
    ghostTime: 1.2,
    ghostFade: 0.6, // durée du retour des collisions après une libération
    maxSpeed: 4, // vitesse maxi d'une lettre : plus vite, elles s'encastraient en se regroupant
    ghostSoftness: 0.35, // part des collisions conservée pendant une libération
    unlockRatio: 0.5,
    escape: 9,
    churn: 0.18,
    contact: 450, // plus bas : les lettres s'enfoncent un peu l'une dans l'autre (rendu en bosses) au lieu de rester à distance
    contactPoints: 12, // un contact compte au plus pour 12 couples de sphères : au-delà, l’amorti cumulé renvoie les lettres
    slop: 0.025, // interpénétration tolérée (rendue en bosse)
    separation: 0.35, // part de l'excès corrigée à chaque sous-pas
    contactDamping: 10,
    friction: 2,
    linearDamping: 2.6,
    angularDamping: 2.3,
    cursorRadius: 0.22,
    // Mollesse
    // Préréglage « pâte molle, sans rebond »
    squish: 1.2, // part de l'enfoncement rendue en bosse
    dentRadius: 0.45,
    // Curseur, comme dans Squish : pas de creux, la matière est entraînée
    // selon la vitesse du geste, puis revient vite avec une petite ondulation.
    touchRadius: 0.38, // distance du curseur à la lettre où la matière commence à suivre
    smear: 0.13, // déplacement de la matière par unité de vitesse du curseur
    smearMax: 0.22, // déplacement maxi
    smearRadius: 0.8, // étendue de la zone entraînée : large, la lettre ploie au lieu de se creuser
    smearStiffness: 170, // retour de la matière : ≈ 2 oscillations par seconde
    smearDamping: 7, // amorti faible : une petite ondulation, pas de tremblement
    stretch: 0.12, // étirement selon la vitesse
    stretchMax: 0.35,
    flex: 2.5, // flexion sous la pression
    softStiffness: 130, // matière élastique : elle reprend vite sa forme
    softDamping: 23, // ≈ amorti critique (2√130 ≈ 22,8) : retour franc, sans rebond
    push: 10, // le curseur creuse la matière plus qu'il ne bouscule la lettre
    pushSpeed: 1.5, // vitesse du curseur (unités/s) à partir de laquelle la poussée est entière
    drag: 2.5,
    cursorPoints: 6, // le curseur agit au plus sur l’équivalent de 6 sphères par lettre
    // Changement de couleurs en vague au clic, façon Squish
    paintStagger: 0.07, // décalage entre deux lettres voisines (s)
    pop: 2.2, // rétraction de la lettre au changement de couleur
    popStiffness: 170, // regonflement : ≈ 2 oscillations par seconde
    popDamping: 7, // amorti faible : la lettre tremble en regonflant
    kick: 1.2, // poussée donnée à la lettre recolorée, dans l'amas
    colorFade: 0.55, // fondu d'une couleur à l'autre (s)
    // Saisie, façon Squish : on attrape une lettre et on l'étire.
    grabRadius: 1, // étendue de la matière entraînée autour du point saisi
    grabMax: 1.1, // étirement maxi
    grabFollow: 500, // raideur du suivi de la main (élevée : la matière colle au geste)
    grabStiffness: 160, // retour au lâcher : ≈ 2 oscillations par seconde
    grabDamping: 4.5, // amorti faible : la lettre revient en gelée
    grabPull: 45, // ressort qui entraîne la lettre vers la main
    grabPullDamping: 6, // son amorti : la lettre suit sans fouetter
    // Fond, d'après Squish
    glow: 0.25, // halo lumineux derrière l’amas (0,45 dans Squish, sur fond sombre)
    // Dans une page (`frame`), ni l'un ni l'autre : le fond doit rester celui
    // du hero autour du texte et de la carte.
    shade: frame ? 0 : 0.2, // assombrissement du bas de l'écran
    vignette: frame ? 0 : 0.35, // coins assombris (Squish : 0,35)
    grain: 0.012, // grain animé (Squish : 0,012)
    // Cadrage automatique, façon Squish : la caméra cadre le mot, puis l'amas
    // (plus compact) quand il se forme, et suit son centre.
    autoFrame: true,
    frameMargin: 1, // marge autour de l'amas (1 = l'amas touche le bord)
    frameSpeed: 2, // vitesse de recadrage (s⁻¹)
    heapZone: 1.1, // rayon de l'amas, en hauteurs de la zone du mot (avec `frame`)
    autoForm: 3.5, // tactile : s sans geste avant que l'amas se forme tout seul
    autoHold: 7, // tactile : s sans geste avant qu'il se dénoue
    orbitReach: 0.9, // distance à l'amas en deçà de laquelle on peut le faire tourner sans le dénouer
    orbitGrace: 0.6, // délai avant de dénouer l'amas quand le curseur en sort de peu (s)
    ao: 0.8, // occlusion ambiante : creux et contacts entre lettres assombris
    aoRange: 0.45, // portée de l'occlusion (distance à la surface voisine)
    shadow: 0.65, // intensité des ombres portées entre les lettres (0,65 dans Squish)
  };

  let pointerInside = false;
  function updatePointer(e) {
    pointerInside = true;
    // Repère du canevas, qui n'est pas forcément calé sur la fenêtre.
    const box = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    raycaster.ray.intersectPlane(plane, pointerWorld);
  }

  function setTangled(on) {
    if (on === tangled) return;
    tangled = on;
    lastChange = time;
    // Les lettres proches du curseur partent les premières. Sans curseur
    // connu (démonstration automatique au doigt), depuis le milieu : la
    // position par défaut, loin hors champ, retardait le départ de 9 s.
    const from = Math.abs(pointerWorld.x) > 20 ? 0 : pointerWorld.x;
    const maxD = Math.max(...letters.map((l) => Math.abs(l.rest.x - from)));
    for (const l of letters) {
      const d = Math.abs(l.rest.x - from);
      l.delay = on ? d * tuning.stagger : (maxD - d) * tuning.stagger * 0.55;
    }
  }

  function hoverTest() {
    if (grab || orbit || settling()) return;
    // Entrée : sur le logo. Sortie : marge plus large (hystérésis), pour ne
    // pas dénouer au moindre frôlement du bord.
    const m = tangled ? 0.2 : 0.04;
    const onLogo =
      pointerWorld.x > bounds.min.x - m &&
      pointerWorld.x < bounds.max.x + m &&
      pointerWorld.y > bounds.min.y - m &&
      pointerWorld.y < bounds.max.y + m;
    // Une fois formé, l'amas reste tant que le curseur est dessus (ou tout près).
    const onHeap =
      tangled &&
      letters.some((l) => raycaster.ray.distanceToPoint(l.mesh.position) < l.body.radius + 0.3);
    // Tout près de l'amas, il ne se dénoue qu'après un court délai : le temps
    // d'appuyer sur le fond pour le faire tourner (il reste alors formé).
    const nearHeap =
      tangled &&
      letters.some((l) => raycaster.ray.distanceToPoint(l.mesh.position) < l.body.radius + tuning.orbitReach);
    if (onLogo || onHeap) {
      leaveAt = null;
      setTangled(true);
    } else if (nearHeap) {
      leaveAt ??= time + tuning.orbitGrace;
    } else {
      leaveAt = null;
      setTangled(false);
    }
  }
  /*
   * Tactile : démonstration automatique. Sans geste, l'amas se forme au bout
   * de quelques secondes, vit un moment, puis se dénoue, en boucle : on voit
   * l'animation sans rien toucher. Le moindre geste repousse l'échéance.
   */
  let lastTouch = 0; // dernier geste au doigt
  let lastChange = 0; // dernier nouement ou dénouement
  function autoplay() {
    if (!TOUCH || grab || orbit || settling()) return;
    const quiet = time - Math.max(lastTouch, lastChange);
    if (!tangled && quiet > tuning.autoForm) setTangled(true);
    else if (tangled && quiet > tuning.autoHold) setTangled(false);
  }

  let leaveAt = null; // date du dénouement différé (curseur tout près de l'amas)

  // À l'ouverture, le mot reste lisible un instant avant de réagir au curseur.
  const SETTLE = 0.7;
  let openedAt = 0;
  let wasSettling = true;
  function settling() {
    return time < openedAt + SETTLE;
  }

  // ---------------------------------------------------------------- saisie

  // Lettre saisie : point saisi (repère local, lettre déformée) et
  // profondeur sur le rayon, gardée pendant tout le geste.
  let grab = null;
  const pickW = new THREE.Vector3();
  const grabTarget = new THREE.Vector3();

  /** Lettre sous le curseur, et le point saisi : la sphère la plus proche de la caméra. */
  function pick() {
    let best = null;
    for (const l of letters) {
      const u = l.uniforms;
      const s = l.mesh.scale.x;
      l.mesh.updateMatrixWorld();
      for (const pr of l.proxies) {
        deform(proxyW, pr.p, u);
        pickW.copy(proxyW).applyMatrix4(l.mesh.matrixWorld);
        if (raycaster.ray.distanceToPoint(pickW) > (pr.r + l.extra) * s) continue;
        const depth = pickW.sub(raycaster.ray.origin).dot(raycaster.ray.direction);
        if (!best || depth < best.depth) best = { l, at: proxyW.clone(), depth };
      }
    }
    return best;
  }

  // Clic court (sans glisser) sur une lettre : nouvelles couleurs depuis elle.
  let down = null;

  // Rotation de la vue, façon Squish : glisser sur le fond fait tourner la
  // caméra autour de l'amas, avec de l'inertie au lâcher ; sans geste pendant
  // 2,5 s, elle revient lentement de face.
  let orbit = null; // dernière position du pointeur pendant le glisser
  const view = { yaw: 0, pitch: 0, vYaw: 0, vPitch: 0, idle: 0, distance: 0, target: new THREE.Vector3() };
  const heapCentroid = new THREE.Vector3();

  /** Lettre dont le centre est le plus proche du rayon du curseur. */
  function nearestLetter() {
    let best = letters[0];
    let bestD = Infinity;
    for (const l of letters) {
      const d = raycaster.ray.distanceToPoint(l.body.x);
      if (d < bestD) {
        bestD = d;
        best = l;
      }
    }
    return best;
  }

  function release(e) {
    // Clic court : nouvelles couleurs depuis la lettre cliquée, ou à défaut la plus
    // proche du curseur (l'amas bouge : viser juste n'est pas exigé).
    // Au doigt, sans survol : toucher le logo (ou le fond) forme l'amas ;
    // dans l'amas, toucher une lettre change les couleurs, toucher le fond le
    // dénoue.
    if (down && e && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8 && performance.now() - down.t < 400) {
      if (e.pointerType !== 'touch') recolor(letters.indexOf(down.l ?? nearestLetter()));
      else if (!down.wasTangled) setTangled(true);
      else if (down.l) recolor(letters.indexOf(down.l));
      else setTangled(false);
    }
    down = null;
    view.idle = 0;
    const was = grab || orbit;
    orbit = null;
    if (grab) {
      grab = null;
      stage.classList.remove('is-grabbing');
    }
    if (was && e?.pointerType !== 'touch') hoverTest();
  }

  stage.addEventListener('pointermove', (e) => {
    if (orbit) {
      view.vYaw = -(e.clientX - orbit.x) * 0.006;
      view.vPitch = -(e.clientY - orbit.y) * 0.004;
      view.yaw = THREE.MathUtils.clamp(view.yaw + view.vYaw, -1, 1);
      view.pitch = THREE.MathUtils.clamp(view.pitch + view.vPitch, -0.6, 0.6);
      orbit.x = e.clientX;
      orbit.y = e.clientY;
      view.idle = 0;
    }
    if (e.pointerType === 'touch' && !grab) return;
    updatePointer(e);
    hoverTest();
    // Main ouverte au-dessus d'une lettre de l'amas : elle s'attrape.
    if (!grab && e.pointerType !== 'touch') canvas.classList.toggle('is-grabbable', tangled && !!pick());
  });
  stage.addEventListener('pointerleave', (e) => {
    // Au doigt, chaque toucher se termine par un pointerleave : il dénouait
    // aussitôt l'amas qu'on venait de former.
    if (e.pointerType === 'touch') return;
    pointerInside = false;
    if (!grab) setTangled(false);
  });
  canvas.addEventListener('pointerdown', (e) => {
    updatePointer(e);
    // Dans l'amas, une lettre se saisit (au doigt aussi) ; ailleurs, le
    // toucher noue ou dénoue l'amas.
    const hit = e.button === 0 ? pick() : null;
    down = { x: e.clientX, y: e.clientY, t: performance.now(), l: hit?.l, wasTangled: tangled };
    lastTouch = time;
    if (hit && tangled && !reducedMotion) {
      grab = hit;
      canvas.setPointerCapture(e.pointerId);
      stage.classList.add('is-grabbing');
      e.preventDefault();
    } else if (!hit && e.button === 0) {
      // Fond : la vue tourne au glisser.
      orbit = { x: e.clientX, y: e.clientY };
      leaveAt = null;
      view.vYaw = view.vPitch = 0;
      canvas.setPointerCapture(e.pointerId);
      stage.classList.add('is-orbiting');
    }
  });
  canvas.addEventListener('lostpointercapture', () => stage.classList.remove('is-orbiting'));
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  // ---------------------------------------------------------------- cadrage

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    backdropUniforms.uSize.value.set(w, h);
    // Grille du hero : cellule de 6,6667vw, lignes décalées de 2,85vw, points
    // de (−0,4167vw ; −0,486vw), sauf grille fournie.
    const vw = w / 100;
    const pattern = grid?.() ?? { cell: 6.6667 * vw, lines: [2.85 * vw, 2.85 * vw], dots: [-0.4167 * vw, -0.486 * vw] };
    backdropUniforms.uCell.value = pattern.cell;
    backdropUniforms.uLines.value.set(...pattern.lines);
    backdropUniforms.uDots.value.set(...pattern.dots);
    camera.aspect = w / h;
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const zone = frame?.();
    if (zone) {
      // Mot de la largeur de la zone, centré sur elle : la projection est
      // décalée (setViewOffset) pour que l'axe de la caméra tombe sur la zone.
      const center = bounds.getCenter(new THREE.Vector2());
      const distance = (h * (bounds.max.x - bounds.min.x)) / (2 * t * zone.width);
      const scale = h / (2 * t * distance); // px par unité au plan du mot
      camera.userData.distance = distance;
      camera.userData.zone = zone;
      camera.setViewOffset(w, h,
        w / 2 + center.x * scale - (zone.x + zone.width / 2),
        h / 2 - center.y * scale - (zone.y + zone.height / 2),
        w, h);
      backdropUniforms.uGlowCenter.value.set((zone.x + zone.width / 2) / w, (zone.y + zone.height / 2) / h);
      return;
    }
    // Marge latérale réduite sur un écran étroit (téléphone en portrait) : le
    // mot y paraissait minuscule.
    const fit = new THREE.Vector2(bounds.max.x - bounds.min.x + (w < h ? 0.25 : 0.9), 3.4);
    camera.userData.distance = Math.max(fit.y / 2 / t, fit.x / 2 / (t * camera.aspect));
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  // Caméra posée d'emblée à sa place : partie de l'origine, elle reculait
  // pendant la première seconde.
  camera.position.set(0, 0, camera.userData.distance);

  // ---------------------------------------------------------------- boucle

  const timer = new THREE.Timer();
  const tmpQ = new THREE.Quaternion();
  const tmpV = new THREE.Vector3();
  let time = 0;

  const invMatrix = new THREE.Matrix4();
  const invQ = new THREE.Quaternion();
  const proxyW = new THREE.Vector3();

  /** Bosses de contact et pression du curseur, ramenées dans le repère de la lettre. */
  function soften(l, dt) {
    const u = l.uniforms;
    l.mesh.updateMatrixWorld();
    invMatrix.copy(l.mesh.matrixWorld).invert();
    invQ.copy(l.mesh.quaternion).invert();
    const s = l.mesh.scale.x;
    const engaged = Math.min(Math.max(l.p, 0), 1);

    l.contacts.forEach((c, j) => {
      const dent = l.dents[j];
      // Plafond : au-delà, la bosse creuserait la lettre au lieu de l'aplatir.
      // Cible, point et direction lissés : le relevé des contacts varie d'une
      // image à l'autre, et les creux sautillaient.
      const target = c.weight > 0 ? Math.min(c.depth * tuning.squish, tuning.dentRadius * 0.28) * engaged : 0;
      dent.target = (dent.target ?? 0) + (target - (dent.target ?? 0)) * Math.min(dt * 8, 1);
      spring(dent, dent.target, dt);
      if (j >= u.uDent.value.length) return;
      if (c.weight > 0) {
        tmpV.copy(c.point).applyMatrix4(invMatrix);
        const d = u.uDent.value[j];
        const fresh = dent.d < 1e-4;
        d.x += (tmpV.x - d.x) * (fresh ? 1 : 0.2);
        d.y += (tmpV.y - d.y) * (fresh ? 1 : 0.2);
        d.z += (tmpV.z - d.z) * (fresh ? 1 : 0.2);
        d.w = tuning.dentRadius / s;
        tmpV.copy(c.normal).applyQuaternion(invQ);
        if (fresh || !dent.n) dent.n = tmpV.clone();
        else dent.n.lerp(tmpV, 0.2).normalize();
        u.uDentN.value[j].copy(dent.n);
      } else if (dent.n) {
        u.uDentN.value[j].copy(dent.n);
      }
      u.uDentN.value[j].setLength(Math.max(dent.d, -0.02) / s);
    });

    // Curseur : la sphère de la lettre la plus proche du rayon donne la
    // distance et le point d'appui.
    let near = Infinity;
    let nearest = -1;
    if (!reducedMotion && pointerInside) {
      l.proxies.forEach((pr, i) => {
        deform(proxyW, pr.p, u).applyMatrix4(l.mesh.matrixWorld);
        const d = raycaster.ray.distanceToPoint(proxyW) - (pr.r + l.extra) * s;
        if (d < near) {
          near = d;
          nearest = i;
        }
      });
    }
    const raw = !grab && near < tuning.touchRadius * 0.5 ? 1 - Math.max(near, 0) / (tuning.touchRadius * 0.5) : 0;
    // Contact lissé : la sphère la plus proche change d'une image à l'autre.
    l.press = (l.press ?? 0) + (raw - (l.press ?? 0)) * Math.min(dt * 10, 1);
    const press = l.press;
    // Point d'appui, dans le repère de la lettre : il glisse avec le curseur
    // au lieu de sauter d'une sphère à l'autre.
    if (nearest >= 0 && raw > 0) {
      deform(proxyW, l.proxies[nearest].p, u);
      if (!l.smearAt || l.smear.lengthSq() < 1e-6) l.smearAt = proxyW.clone();
      else l.smearAt.lerp(proxyW, Math.min(dt * 12, 1));
    }
    // Traînée façon Squish : la matière suit la vitesse du curseur, sans
    // creux. Elle revient dès que le geste s'arrête ou s'éloigne, par un
    // ressort peu amorti : une petite ondulation, puis plus rien. Cible
    // lissée : la vitesse du curseur est bruitée d'un événement à l'autre.
    tmpV
      .copy(cursor.velocity)
      .multiplyScalar(tuning.smear * press * engaged)
      .clampLength(0, tuning.smearMax)
      .applyQuaternion(invQ)
      .divideScalar(s);
    l.smearTarget.lerp(tmpV, Math.min(dt * 14, 1));
    {
      const k = tuning.smearStiffness;
      const c = reducedMotion ? 2 * Math.sqrt(k) : tuning.smearDamping;
      const h = Math.min(dt, 0.05) / 3;
      for (let i = 0; i < 3; i++) {
        l.smearV.x += (k * (l.smearTarget.x - l.smear.x) - c * l.smearV.x) * h;
        l.smearV.y += (k * (l.smearTarget.y - l.smear.y) - c * l.smearV.y) * h;
        l.smearV.z += (k * (l.smearTarget.z - l.smear.z) - c * l.smearV.z) * h;
        l.smear.addScaledVector(l.smearV, h);
      }
    }
    if (l.smearAt) u.uSmearAt.value.set(l.smearAt.x, l.smearAt.y, l.smearAt.z, tuning.smearRadius / s);
    u.uSmear.value.copy(l.smear);

    // Saisie : la matière autour du point saisi rejoint la main (à la même
    // profondeur qu'à la prise), dans la limite de grabMax. Au lâcher, elle
    // revient par un ressort peu amorti : la lettre tremble comme une gelée.
    const held = grab && grab.l === l;
    if (held) {
      // Point saisi tel qu'il serait sans l'étirement.
      tmpV.copy(grab.at).applyMatrix4(l.mesh.matrixWorld);
      proxyW.copy(raycaster.ray.origin).addScaledVector(raycaster.ray.direction, grab.depth).sub(tmpV);
      l.grabTarget.copy(proxyW.clampLength(0, tuning.grabMax)).applyQuaternion(invQ).divideScalar(s);
      u.uGrabAt.value.set(grab.at.x, grab.at.y, grab.at.z, tuning.grabRadius / s);
    } else {
      l.grabTarget.set(0, 0, 0);
    }
    {
      const k = held ? tuning.grabFollow : tuning.grabStiffness;
      const c = held || reducedMotion ? 2 * Math.sqrt(k) : tuning.grabDamping;
      const h = Math.min(dt, 0.05) / 4;
      for (let i = 0; i < 4; i++) {
        l.grabV.x += (k * (l.grabTarget.x - l.grab.x) - c * l.grabV.x) * h;
        l.grabV.y += (k * (l.grabTarget.y - l.grab.y) - c * l.grabV.y) * h;
        l.grabV.z += (k * (l.grabTarget.z - l.grab.z) - c * l.grabV.z) * h;
        l.grab.addScaledVector(l.grabV, h);
      }
      if (!held && l.grab.lengthSq() < 1e-8 && l.grabV.lengthSq() < 1e-8) l.grab.set(0, 0, 0);
    }
    u.uGrab.value.copy(l.grab);

    // Étirement dans le sens du mouvement ; le ressort, en dépassant, écrase
    // la lettre quand elle s'arrête : c'est la gelée.
    const speed = l.velocity.length();
    if (speed > 0.05) l.stretchDir.copy(l.velocity).normalize().applyQuaternion(invQ);
    // Seulement dans l'amas : pendant le retour, la vitesse du trajet étirait
    // les lettres jusqu'à les faire déborder sur leurs voisines.
    const inHeap = THREE.MathUtils.clamp(l.p, 0, 1) ** 2;
    spring(l.stretch, reducedMotion ? 0 : Math.min(speed * tuning.stretch, tuning.stretchMax) * inHeap, dt);
    u.uStretch.value.set(l.stretchDir.x, l.stretchDir.y, l.stretchDir.z, l.stretch.d);

    // Flexion : la lettre plie sous le doigt et sous les lettres qui l'appuient.
    const pressure = (l.smear.length() * s) / tuning.smearMax + l.dents.reduce((sum, d) => sum + Math.max(d.d, 0), 0) * 6;
    spring(l.flex, reducedMotion ? 0 : Math.min(pressure, 1.5) * tuning.flex * l.flexSign, dt);
  }

  /**
   * Déformation libre : rien n'est figé. L'axe d'enroulement tourne, la
   * courbure change de signe, la torsion de sens, une ondulation parcourt la
   * lettre ; le tout s'emballe quand on la pousse ou qu'elle bouge vite.
   */
  function writhe(l, p, dt) {
    const u = l.uniforms;
    const f = l.freq;
    const k = time * tuning.writheSpeed;
    const wave = (i, j) => 0.6 * Math.sin(k * f[i] + l.phase * (i + 1)) + 0.4 * Math.sin(k * f[j] * 1.7 + l.phase * (j + 2));
    const engaged = reducedMotion ? 0 : p;
    // Agitation : vitesse, traînée du curseur, contacts.
    const agitation = Math.min(
      l.velocity.length() * 0.4 + l.smear.length() * l.mesh.scale.x * 6 + l.grab.length() * l.mesh.scale.x * 1.5 + l.dents.reduce((s, d) => s + Math.max(d.d, 0), 0) * 4,
      1,
    );
    l.agitation = (l.agitation ?? 0) + (agitation - (l.agitation ?? 0)) * Math.min(dt * 3, 1);
    const amount = engaged * tuning.writhe * (0.55 + 0.9 * l.agitation);
    l.writhePhase = (l.writhePhase ?? 0) + dt * tuning.writheSpeed * (1 + l.agitation * 2);

    const maxBend = 0.6 / l.geometry.userData.depth;
    u.uBendAngle.value = l.phase + k * 0.35 * f[0] + wave(1, 2) * 1.2;
    u.uBend.value = THREE.MathUtils.clamp(wave(3, 4) * maxBend * amount + l.flex.d * Math.max(engaged, 0), -maxBend, maxBend);
    u.uTwist.value = wave(5, 6) * tuning.twist * amount;
    u.uWave.value.set(l.phase * 2 + k * 0.2, tuning.wave * amount * (0.5 + 0.5 * wave(7, 0)), 5 + f[2] * 3, l.writhePhase * 3);
  }

  const cursor = { origin: new THREE.Vector3(), dir: new THREE.Vector3(), velocity: new THREE.Vector3(), active: false, radius: 0.2 };
  const lastPointer = new THREE.Vector3();

  function step(dt) {
    time += dt;
    backdropUniforms.uGlow.value = tuning.glow;
    backdropUniforms.uShade.value = tuning.shade;
    key.shadow.intensity = tuning.shadow;
    finishUniforms.uVignette.value = tuning.vignette;
    finishUniforms.uGrain.value = reducedMotion ? 0 : tuning.grain;
    finishUniforms.uTime.value = time;

    // Curseur : rayon caméra, et vitesse lissée dans le plan du logo.
    raycaster.setFromCamera(pointer, camera);
    cursor.origin.copy(raycaster.ray.origin);
    cursor.dir.copy(raycaster.ray.direction);
    tmpV.subVectors(pointerWorld, lastPointer).divideScalar(Math.max(dt, 1e-3));
    if (tmpV.length() > 30) tmpV.set(0, 0, 0); // entrée dans la fenêtre
    cursor.velocity.lerp(tmpV, 0.3);
    lastPointer.copy(pointerWorld);
    cursor.active = tangled && !reducedMotion && !grab;
    cursor.radius = tuning.cursorRadius;

    // Les corps sont simulés pendant tout le trajet, du logo à l'amas et
    // retour : collisions comprises, les lettres ne se traversent plus.
    // L'avancement de chaque lettre dose les forces de l'amas contre le
    // ressort qui la ramène à sa place, et sa taille.
    for (const l of letters) {
      l.heap = Math.min(Math.max(l.p, 0), 1);
      // La lettre ne grossit qu'en quittant sa place : à pleine taille dès le
      // départ, elle débordait sur ses voisines encore côte à côte, et les
      // deux s'imbriquaient trop pour se repousser. Une lettre dont la place
      // dans l'amas est proche de celle du logo finit de grossir sur place.
      const away = Math.min(l.body.x.distanceTo(l.rest) / tuning.growDistance, 1);
      l.grow = physics.resting ? 0 : Math.min(1, Math.max(l.grow ?? 0, away) + (l.heap > 0.9 ? dt / tuning.growTime : 0));
      const target = 1 + (tuning.heapScale - 1) * l.heap * l.grow;
      const rate = ((tuning.heapScale - 1) / tuning.growTime) * dt;
      l.scale += Math.min(Math.max(target - l.scale, -rate), rate);
    }
    const settled =
      !tangled &&
      letters.every(
        (l) =>
          Math.abs(l.p) < 0.01 &&
          Math.abs(l.v) < 0.01 &&
          l.body.x.distanceToSquared(l.rest) < 1e-6 &&
          l.body.v.lengthSq() < 1e-4 &&
          l.body.w.lengthSq() < 1e-4 &&
          Math.abs(l.body.q.w) > 0.99999,
      );
    if (settled) {
      // Revenu au logo : on pose les corps exactement à leur place.
      if (!physics.resting) physics.reset();
      physics.resting = true;
    } else {
      physics.resting = false;
      physics.center.set(pointerWorld.x * tuning.follow, pointerWorld.y * tuning.follow, 0);
      if (!tangled) physics.center.set(0, 0, 0);
      // Lettre saisie : cible à la profondeur de la prise, sur le rayon.
      // Sa laisse se relâche pendant la saisie et se retend après le lâcher.
      for (const l of letters) {
        const held = grab && grab.l === l;
        l.slack = held ? 1 : Math.max((l.slack ?? 0) - dt * 0.8, 0);
      }
      const held = grab && { l: grab.l, at: grab.at, target: grabTarget.copy(raycaster.ray.origin).addScaledVector(raycaster.ray.direction, grab.depth) };
      physics.step(dt, cursor, { ...tuning, grab: held, forming: tangled, churn: reducedMotion ? 0 : tuning.churn * tuning.sway });
    }

    for (const l of letters) {
      l.delay -= dt;
      const target = tangled ? 1 : 0;
      if (l.delay <= 0) {
        // Ressort amorti : l'aller rebondit un peu, le retour tremble comme une gelée.
        const k = tangled ? tuning.tangleStiffness : tuning.untangleStiffness;
        const c = reducedMotion ? 2 * Math.sqrt(k) : tangled ? tuning.tangleDamping : tuning.untangleDamping;
        const sub = 4;
        for (let i = 0; i < sub; i++) {
          const h = dt / sub;
          l.v += (k * (target - l.p) - c * l.v) * h;
          l.p += l.v * h;
        }
      }
      const p = l.p;

      if (l.recolorAt !== null && time >= l.recolorAt) {
        l.recolorAt = null;
        l.hue.from = hueOf(l);
        l.hue.to = l.nextHue;
        // Par le plus court chemin autour du cercle des teintes.
        if (l.hue.to - l.hue.from > Math.PI) l.hue.to -= Math.PI * 2;
        if (l.hue.from - l.hue.to > Math.PI) l.hue.to += Math.PI * 2;
        l.hue.start = reducedMotion ? time - tuning.colorFade : time;
        if (!reducedMotion) {
          l.pop.v -= tuning.pop;
          if (tangled && l.heap > 0.5) {
            tmpV.subVectors(l.body.x, physics.center).normalize();
            l.body.v.addScaledVector(tmpV, tuning.kick);
          }
        }
      }
      l.uniforms.uHue.value = hueOf(l);
      {
        const k = tuning.popStiffness;
        const c = reducedMotion ? 2 * Math.sqrt(k) : tuning.popDamping;
        const h = Math.min(dt, 0.05) / 3;
        for (let i = 0; i < 3; i++) {
          l.pop.v += (-k * l.pop.d - c * l.pop.v) * h;
          l.pop.d += l.pop.v * h;
        }
      }

      // Pose : celle du corps simulé, logo compris.
      l.mesh.position.copy(l.body.x);
      l.mesh.quaternion.copy(l.body.q);
      l.mesh.scale.setScalar(l.scale * (1 + l.pop.d));

      const u = l.uniforms;
      u.uTime.value = time;
      soften(l, dt);
      // Courbure plafonnée selon l'épaisseur : au-delà, la face intérieure se
      // retournerait et se froisserait.
      writhe(l, p, dt);
      // Ondulation de surface : seulement pendant l'enroulement et le
      // dénouement. Liée au curseur, elle faisait trembloter la matière.
      u.uJiggle.value = reducedMotion ? 0 : Math.min(Math.abs(l.v) * tuning.jiggle, tuning.jiggle * 3);

      // Poils : gravité + inertie (ils traînent derrière le mouvement), dans le
      // repère local de la lettre.
      tmpV.copy(l.mesh.position).sub(l.prev).divideScalar(Math.max(dt, 1e-3));
      l.prev.copy(l.mesh.position);
      l.velocity.lerp(tmpV, 0.15);
      const def = MATERIALS[l.key];
      l.drift
        .set(0, -(def.drift || 0), 0)
        .addScaledVector(l.velocity, -0.35 * Math.min(def.drift || 0, 0.6) * 2)
        .applyQuaternion(tmpQ.copy(l.mesh.quaternion).invert());
      u.uDrift.value.copy(l.drift);
      // Souffle seulement hors du logo : au repos, les poils restent immobiles
      // (en bougeant, leur contour scintillait).
      u.uWind.value = reducedMotion ? 0 : (def.wind || 0) * Math.min(Math.max(l.p, 0), 1);
    }

    // Rotation de la vue : inertie au lâcher, puis retour de face après
    // 2,5 s sans geste (comme Squish). Limitée à ±57° de côté et ±34° en
    // hauteur : au-delà, le survol du logo (plan z = 0) ne tiendrait plus.
    view.idle += dt;
    autoplay();
    // Le mot est posé : si le curseur est déjà dessus, l'amas se forme.
    const waiting = settling();
    if (wasSettling && !waiting && pointerInside) hoverTest();
    wasSettling = waiting;
    // Dénouement différé : seulement si aucun geste n'a commencé entre-temps.
    if (leaveAt !== null && time >= leaveAt) {
      leaveAt = null;
      if (!orbit && !grab) setTangled(false);
    }
    if (!orbit) {
      const fade = Math.exp(-dt * 3);
      view.vYaw *= fade;
      view.vPitch *= fade;
      view.yaw = THREE.MathUtils.clamp(view.yaw + view.vYaw * dt * 60, -1, 1);
      view.pitch = THREE.MathUtils.clamp(view.pitch + view.vPitch * dt * 60, -0.6, 0.6);
      if (view.idle > 2.5) {
        const back = 1 - Math.exp(-dt * 0.8);
        view.yaw -= view.yaw * back;
        view.pitch -= view.pitch * back;
      }
    }

    // Caméra : sur une sphère autour de l'origine, plus une légère parallaxe
    // au curseur.
    // Cadrage : du mot à l'amas selon l'avancement moyen des lettres. L'amas
    // est cadré par la sphère qui englobe les lettres autour de leur centre.
    const word = camera.userData.distance;
    const formed = letters.reduce((s, l) => s + THREE.MathUtils.clamp(l.p, 0, 1), 0) / letters.length;
    const blend = tuning.autoFrame ? formed * formed * (3 - 2 * formed) : 0;
    let wantDistance = word;
    heapCentroid.set(0, 0, 0);
    if (blend > 0) {
      for (const l of letters) heapCentroid.add(l.body.x);
      heapCentroid.divideScalar(letters.length);
      let radius = 0;
      for (const l of letters) radius = Math.max(radius, l.body.x.distanceTo(heapCentroid) + l.body.radius * 0.6);
      const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const zone = camera.userData.zone;
      // Avec une zone, l'amas tient dans un cercle de rayon `heapZone` × sa
      // hauteur, autour d'elle ; sinon, dans tout le canevas.
      const heapDistance = zone
        ? (canvas.clientHeight * radius * tuning.frameMargin) / (2 * t * zone.height * tuning.heapZone)
        : (radius * tuning.frameMargin) / (t * Math.min(camera.aspect, 1));
      wantDistance = word + (heapDistance - word) * blend;
      heapCentroid.multiplyScalar(blend);
    }
    const follow = 1 - Math.exp(-dt * tuning.frameSpeed);
    if (!view.distance) view.distance = word;
    view.distance += (wantDistance - view.distance) * follow;
    view.target.lerp(heapCentroid, follow * 0.75);

    const px = THREE.MathUtils.clamp(pointer.x, -1, 1);
    const py = THREE.MathUtils.clamp(pointer.y, -1, 1);
    const d = view.distance;
    const cp = Math.cos(view.pitch);
    tmpV.set(Math.sin(view.yaw) * cp * d + px * 0.35 * Math.cos(view.yaw), Math.sin(view.pitch) * d + py * 0.2, Math.cos(view.yaw) * cp * d - px * 0.35 * Math.sin(view.yaw));
    tmpV.add(view.target);
    camera.position.lerp(tmpV, orbit ? 0.35 : 0.08);
    camera.lookAt(view.target);
    // Les lumières tournent avec la vue, comme le soleil de Squish : l'amas
    // garde son éclairage, vu de n'importe quel côté.
    key.position.copy(key.userData.base).applyAxisAngle(THREE.Object3D.DEFAULT_UP, view.yaw);
    rim.position.copy(rim.userData.base).applyAxisAngle(THREE.Object3D.DEFAULT_UP, view.yaw);
    updateAo();
  }

  /** Remet le mot à sa place, comme au premier affichage. */
  function restart() {
    grab = orbit = down = leaveAt = null;
    stage.classList.remove('is-grabbing', 'is-orbiting');
    canvas.classList.remove('is-grabbable');
    tangled = pointerInside = false;
    pointer.set(0, 0);
    pointerWorld.set(99, 99, 0);
    physics.reset();
    physics.resting = true;
    for (const l of letters) {
      l.p = l.v = l.delay = l.heap = l.grow = l.slack = l.press = l.agitation = 0;
      l.scale = 1;
      l.prev.copy(l.rest);
      for (const motion of [l.velocity, l.smear, l.smearV, l.smearTarget, l.grab, l.grabV]) motion.set(0, 0, 0);
      for (const s of [l.stretch, l.flex, l.pop, ...l.dents]) Object.assign(s, { d: 0, v: 0, target: 0 });
    }
    Object.assign(view, { yaw: 0, pitch: 0, vYaw: 0, vPitch: 0, idle: 0, distance: 0 });
    view.target.set(0, 0, 0);
    openedAt = lastTouch = lastChange = time;
    wasSettling = true;
    resize();
    camera.position.set(0, 0, camera.userData.distance);
  }

  function render(now) {
    timer.update(now);
    step(Math.min(timer.getDelta(), 1 / 30));
    renderer.render(scene, camera);
  }

  let playing = false;
  return {
    /** Démarre depuis le mot au repos ; résolu quand la première image est dessinée. */
    async play() {
      playing = true;
      restart();
      step(1 / 60);
      await renderer.compileAsync(scene, camera);
      if (!playing) return; // refermé entre-temps
      renderer.render(scene, camera);
      renderer.setAnimationLoop(render);
    },
    pause() {
      playing = false;
      renderer.setAnimationLoop(null);
    },
    /** Met en veille sans rien remettre à zéro (scène hors de vue). */
    hold() {
      renderer.setAnimationLoop(null);
    },
    /** Reprend là où `hold` s'était arrêté. */
    resume() {
      if (playing) renderer.setAnimationLoop(render);
    },
  };
}
