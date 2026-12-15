import { portalParticle } from "./portal-particle";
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
        const falloff = 1 - clamp(waveDistance / reach);
        const waveForce = portalRadius > 6 && waveDistance > 0
          ? falloff ** 2 * waveAmplitude / waveDistance
          : 0;
        const radius = point.radius * scale;
        const clearance = portalRadius + radius + 3;
        const contact = solidPortal && portalRadius > 0 && waveDistance > 0;
        const shoulder = 48;
        const gap = waveDistance - clearance;
        const compression = Math.max(0, -gap) + shoulder * .42 * (1 - clamp(Math.max(0, gap) / shoulder)) ** 2;
        const radial = contact ? compression / waveDistance : waveForce;
        const targetX = contact ? waveX * radial : dx * push + waveX * radial;
        const targetY = contact ? waveY * radial : dy * push + waveY * radial;
        point.dx += (targetX - point.dx) * (contact ? 1 : .2);
        point.dy += (targetY - point.dy) * (contact ? 1 : .2);
        if (reduced.matches || Math.hypot(targetX - point.dx, targetY - point.dy) < .05) {
          point.dx = reduced.matches ? 0 : targetX;
          point.dy = reduced.matches ? 0 : targetY;
        } else moving = true;

        context.moveTo(x + point.dx + radius, y + point.dy);
        context.arc(x + point.dx, y + point.dy, radius, 0, 2 * Math.PI);
      }
      context.fill();
      if (moving) schedule();
    }

    function resize() {
      ({ width, height } = canvas.getBoundingClientRect());
      const wordmark = logoElement.getBoundingClientRect();
      scale = wordmark.width / 1267;
      for (const point of points) {
        point.waveX = (point.x - portalParticle.x) * scale;
        point.waveY = (point.y - portalParticle.y) * scale;
        point.waveDistance = Math.hypot(point.waveX, point.waveY);
      }
      paddingX = (width - wordmark.width) / 2;
      paddingY = (height - wordmark.height) / 2;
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
    new ResizeObserver(resize).observe(logoElement);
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
