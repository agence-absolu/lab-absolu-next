import { portalParticle } from "./portal-particle";
import { portalWave } from "./portal-wave";
import logoMarkup from "./absolu-logo-billes.svg?raw";

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = matchMedia("(hover: hover) and (pointer: fine)");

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
      // Aspiration par le cercle (homepage-v2) : moment où la bille décroche
      // et courbure de sa trajectoire, propres à chacune.
      release: .46 + Math.random() * .12,
      spin: (Math.random() - .5) * .5,
    };
  });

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
      // Un tracé par niveau de luminosité, du plus profond au plus proche.
      const shades = Array.from({ length: 11 }, () => null);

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
        let shade = 1;
        if (solidPortal) {
          // Surface en relief vue légèrement de biais : à l'approche du front,
          // la bille descend dans un creux puis monte sur une crête. La hauteur
          // se lit par le décalage vertical, la taille et la luminosité, sans
          // écarter les billes du centre (elles s'amasseraient). Elle plonge
          // ensuite sous le cercle en s'éloignant. Tout découle du rayon, donc
          // s'inverse au retour.
          const approach = wave.reach > 0 ? clamp(1 - (waveDistance - portalRadius) / wave.reach) : 0;
          const fall = clamp((approach - point.release) / (.95 - point.release));
          const pull = fall * fall * (3 - 2 * fall);
          const level = -Math.sin(approach * Math.PI * 4) * Math.min(1, approach * 3) * wave.strength * (1 - pull);
          const inside = Math.min(waveDistance, portalRadius * .6);
          const reached = waveDistance * (1 - pull) + inside * pull;
          const cos = Math.cos(point.spin * pull);
          const sin = Math.sin(point.spin * pull);
          const ux = waveDistance > 0 ? waveX / waveDistance : 0;
          const uy = waveDistance > 0 ? waveY / waveDistance : 0;
          offsetX = (ux * cos - uy * sin) * reached - waveX;
          offsetY = (ux * sin + uy * cos) * reached - waveY - level * wave.height;
          // +15 % au plus sur la crête, pour garder de l'air entre les billes
          // (elles se touchent à +33 %).
          radius *= (1 + level * (level > 0 ? .15 : .5)) * (1 - pull * .6);
          shade = 1 + Math.min(0, level) * .6 - pull * .3;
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

        const path = shades[Math.round(shade * 10)] ??= new Path2D();
        const centerX = x + point.dx + offsetX;
        const centerY = y + point.dy + offsetY;
        path.moveTo(centerX + radius, centerY);
        path.arc(centerX, centerY, radius, 0, 2 * Math.PI);
      }
      shades.forEach((path, index) => {
        if (!path) return;
        context.globalAlpha = index / 10;
        context.fill(path);
      });
      context.globalAlpha = 1;
      if (moving) schedule();
    }

    // homepage-v2 : le canvas couvre tout le hero, pour que les billes
    // soulevées par l'onde ne soient coupées nulle part.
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
