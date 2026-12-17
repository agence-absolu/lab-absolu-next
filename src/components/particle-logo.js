import { portalParticle } from "./portal-particle";
import { portalWave } from "./portal-wave";
import logoMarkup from "./absolu-logo-billes.svg?raw";

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = matchMedia("(hover: hover) and (pointer: fine)");

// Pas de la grille de billes du logo, repris entre deux anneaux.
const PITCH = 12;

// Range les billes sur des anneaux concentriques autour du point (homepage-v2) :
// « ring » est le rayon de l'anneau, « turn » la rotation qui écarte la bille de
// ses voisines pour qu'elles ne se chevauchent pas une fois alignées.
function arrangeRings(points) {
  const rings = new Map();
  for (const point of points) {
    const x = point.x - portalParticle.x;
    const y = point.y - portalParticle.y;
    point.ring = Math.round(Math.hypot(x, y) / PITCH) * PITCH;
    point.angle = Math.atan2(y, x);
    point.turn = 0;
    if (point.ring) rings.set(point.ring, [...rings.get(point.ring) ?? [], point]);
  }
  for (const [ring, members] of rings) {
    members.sort((a, b) => a.angle - b.angle);
    const gap = Math.min(PITCH * .98 / ring, 2 * Math.PI / members.length);
    for (let pass = 0; pass < 40 && members.length > 1; pass++) {
      members.forEach((point, index) => {
        const next = members[(index + 1) % members.length];
        const lap = index === members.length - 1 ? 2 * Math.PI : 0;
        const overlap = gap - (next.angle + next.turn + lap - point.angle - point.turn);
        if (overlap <= 0) return;
        point.turn -= overlap / 2;
        next.turn += overlap / 2;
      });
    }
  }
}

export function mountParticleLogo(logoElement, { portal = false } = {}) {
  const solidPortal = portal && logoElement.closest(".homepage-v2");
  const canvas = logoElement.querySelector("canvas");
  const context = canvas.getContext("2d");
  if (!context) return;
  const logo = new DOMParser().parseFromString(logoMarkup, "image/svg+xml");
  const points = [...logo.querySelectorAll("circle")].map((circle, index) => {
    const x = Number(circle.getAttribute("cx"));
    const y = Number(circle.getAttribute("cy"));
    return {
      x,
      y,
      portalOrigin: portal && x === portalParticle.x && y === portalParticle.y,
      radius: Number(circle.getAttribute("r")),
      delay: x / 1267 * 185 + index % 17 * 3,
      drift: (index % 13 - 6) * 2,
      bendWeight: (.125 + .875 * (y / 272.125) ** 1.65) * (.75 + Math.random() * .5),
      bendThreshold: .02 + Math.random() * .12,
      dx: 0,
      dy: 0,
    };
  });

  if (solidPortal) arrangeRings(points);

  if (points.length) {
    let width, height, scale, paddingX, paddingY;
    let pointer = null;
    let portalRadius = 0;
    let frame = 0;
    let started;
    let footerEntrance = logoElement.dataset.footerEntrance === undefined
      ? null : Number(logoElement.dataset.footerEntrance);
    let bend = 0;
    let bendTarget = 0;
    let lastImpulse = -Infinity;
    let lastFrame;
    const clamp = value => Math.max(0, Math.min(1, value));
    const smooth = value => clamp(value) ** 2 * (3 - 2 * clamp(value));

    function schedule() {
      if (!frame) frame = requestAnimationFrame(draw);
    }

    function draw(now) {
      frame = 0;
      started ??= now;
      const elapsed = reduced.matches ? 1000 : footerEntrance === null ? now - started : footerEntrance * 820;
      const frameTime = lastFrame === undefined ? 16 : Math.min(32, now - lastFrame);
      lastFrame = now;
      const target = !reduced.matches && footerEntrance === 1 && now - lastImpulse < 65 ? bendTarget : 0;
      const response = target > bend ? 38 : 115;
      bend += (target - bend) * (1 - Math.exp(-frameTime / response));
      if (target === 0 && bend < .003) bend = 0;
      const maxDrop = Math.min(16, Math.max(7, width * .014));
      const activePointer = bend > 0 ? null : pointer;
      const reach = 56 + portalRadius * 2.8;
      const waveAmplitude = Math.min(340, 18 + portalRadius * .62);
      const wave = portalWave(portalRadius, scale);
      let moving = (footerEntrance === null && elapsed < 820) || target > 0 || bend > 0;

      context.clearRect(0, 0, width, height);
      context.fillStyle = "#fbf8f6";
      context.beginPath();

      for (const point of points) {
        if (solidPortal && point.portalOrigin && portalRadius > 0) continue;
        const rise = point.portalOrigin && !solidPortal ? 0 : (1 - clamp((elapsed - point.delay) / 580)) ** 3;
        const x = paddingX + point.x * scale + point.drift * rise;
        const onset = clamp((bend - point.bendThreshold) / .16);
        const drop = bend * maxDrop * point.bendWeight * onset * onset * (3 - 2 * onset);
        const y = paddingY + point.y * scale + rise * 42 + drop;
        const dx = activePointer && !point.portalOrigin ? x - activePointer.x : 0;
        const dy = activePointer && !point.portalOrigin ? y - activePointer.y : 0;
        const distance = Math.hypot(dx, dy);
        const push = distance > 0 ? (1 - clamp(distance / 104)) ** 2 * 48 / distance : 0;
        const { waveX, waveY, waveDistance } = point;
        let radius = point.radius * scale;
        let offsetX = 0;
        let offsetY = 0;
        if (solidPortal) {
          // Onde à plat : à l'approche du front, les billes s'alignent sur leur
          // anneau, qui oscille légèrement, puis le cercle aspire les anneaux un
          // par un. Aucun relief ni changement de couleur, tout reste en 2D.
          // L'amplitude resserre les anneaux de 18 % au plus (ils se touchent à
          // 25 %). Tout découle du rayon, donc s'inverse au retour.
          const ring = point.ring * scale;
          const approach = wave.reach > 0 ? clamp(1 - (ring - portalRadius) / wave.reach) : 0;
          const gather = smooth(approach / .45);
          const pull = smooth((approach - .6) / .35);
          const level = -Math.sin(approach * Math.PI * 4) * Math.min(1, approach * 3) * wave.strength * (1 - pull);
          const aligned = waveDistance + (ring - waveDistance) * gather + level * wave.reach * .014;
          const reached = aligned + (Math.min(ring, portalRadius * .6) - aligned) * pull;
          // Un anneau aspiré raccourcit : ses billes diminuent d'autant, juste
          // assez pour ne jamais se toucher.
          if (pull > 0) radius *= Math.min(1, reached / aligned * 1.15);
          const angle = point.angle + point.turn * gather;
          offsetX = Math.cos(angle) * reached - waveX;
          offsetY = Math.sin(angle) * reached - waveY;
          const targetX = dx * push * (1 - pull);
          const targetY = dy * push * (1 - pull);
          point.dx += (targetX - point.dx) * .25;
          point.dy += (targetY - point.dy) * .25;
          if (reduced.matches || Math.hypot(targetX - point.dx, targetY - point.dy) < .05) {
            point.dx = reduced.matches ? 0 : targetX;
            point.dy = reduced.matches ? 0 : targetY;
          } else moving = true;
        } else {
          const falloff = 1 - clamp(waveDistance / reach);
          const waveForce = portalRadius > 6 && waveDistance > 0
            ? falloff ** 2 * waveAmplitude / waveDistance
            : 0;
          const targetX = dx * push + waveX * waveForce;
          const targetY = dy * push + waveY * waveForce;
          point.dx += (targetX - point.dx) * .2;
          point.dy += (targetY - point.dy) * .2;
          if (reduced.matches || Math.hypot(targetX - point.dx, targetY - point.dy) < .05) {
            point.dx = reduced.matches ? 0 : targetX;
            point.dy = reduced.matches ? 0 : targetY;
          } else moving = true;
        }

        const centerX = x + point.dx + offsetX;
        const centerY = y + point.dy + offsetY;
        context.moveTo(centerX + radius, centerY);
        context.arc(centerX, centerY, radius, 0, 2 * Math.PI);
      }
      context.fill();
      if (moving) schedule();
    }

    // homepage-v2 : le canvas couvre tout le hero, pour que les billes
    // déplacées par l'onde ne soient coupées nulle part.
    const stage = solidPortal ? logoElement.closest(".hero") : null;
    if (stage) canvas.style.pointerEvents = "none";

    function resize() {
      const wordmark = logoElement.getBoundingClientRect();
      if (stage) {
        const area = stage.getBoundingClientRect();
        Object.assign(canvas.style, {
          inset: "auto",
          left: area.left - wordmark.left + "px",
          top: area.top - wordmark.top + "px",
          width: area.width + "px",
          height: area.height + "px",
        });
      }
      const bounds = canvas.getBoundingClientRect();
      ({ width, height } = bounds);
      scale = wordmark.width / 1267;
      for (const point of points) {
        point.waveX = (point.x - portalParticle.x) * scale;
        point.waveY = (point.y - portalParticle.y) * scale;
        point.waveDistance = Math.hypot(point.waveX, point.waveY);
      }
      paddingX = wordmark.left - bounds.left;
      paddingY = wordmark.top - bounds.top;
      const density = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      context.setTransform(density, 0, 0, density, 0, 0);
      cancelAnimationFrame(frame);
      draw(performance.now());
    }

    function reset() {
      pointer = null;
      schedule();
    }

    canvas.hidden = false;
    resize();
    logoElement.classList.add("has-particles");
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(logoElement);
    if (stage) resizeObserver.observe(stage);
    logoElement.addEventListener("pointermove", event => {
      if (event.pointerType === "touch" || !finePointer.matches || reduced.matches) return;
      const bounds = canvas.getBoundingClientRect();
      pointer = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
      schedule();
    }, { passive: true });
    logoElement.addEventListener("pointerleave", reset);
    logoElement.addEventListener("portal-wave", event => {
      portalRadius = event.detail;
      schedule();
    });
    logoElement.addEventListener("footer-logo-entrance", event => {
      footerEntrance = event.detail;
      schedule();
    });
    logoElement.addEventListener("footer-logo-bend", event => {
      bendTarget = event.detail;
      lastImpulse = performance.now();
      schedule();
    });
    reduced.addEventListener("change", reset);
    finePointer.addEventListener("change", reset);
  }
}
