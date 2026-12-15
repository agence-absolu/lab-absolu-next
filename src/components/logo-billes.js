import { gsap } from 'gsap';
import { mountParticleLogo } from './particle-logo';
import { splitTitle } from './split-titles';

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = matchMedia("(hover: hover) and (pointer: fine)");

const trigger = document.querySelector("#project-menu-toggle");
const panel = document.querySelector("#project-menu");
function setPanel(open, origin = trigger) {
  panel.hidden = !open;
  trigger.setAttribute("aria-expanded", String(open));
  if (open) {
    panel.dataset.origin = origin.className === "hero-arrow" ? "hero" : "rail";
    panel.querySelector("h2").focus({preventScroll:true});
    if (!reduced.matches) panel.animate([
      {clipPath:"inset(0 100% 0 0 round 12px)"},
      {clipPath:"inset(0 0 0 0 round 12px)"},
    ], {duration:310,easing:"cubic-bezier(.22,.72,.24,1)"});
  }
}
trigger.addEventListener("click", () => setPanel(panel.hidden));
document.querySelector(".hero-arrow[href='#projets']")?.addEventListener("click", event => {
  event.preventDefault();
  setPanel(panel.hidden, event.currentTarget);
});
document.addEventListener("pointerdown", event => {
  if (!event.target.closest("#project-menu, #project-menu-toggle, .hero-arrow")) setPanel(false);
});
document.addEventListener("keydown", event => {
  if (event.key !== "Escape" || panel.hidden) return;
  setPanel(false);
  (panel.dataset.origin === "hero" ? document.querySelector(".hero-arrow") : trigger).focus({preventScroll:true});
});
panel.querySelectorAll("a").forEach(link => link.addEventListener("click", () => setPanel(false)));
const cards = [...document.querySelectorAll(".featured-card")];
const status = document.querySelector("#featured-status");
let active = 0;
document.querySelectorAll("[data-feature]").forEach(button => button.addEventListener("click", () => {
  cards[active].hidden = true;
  active = (active + Number(button.dataset.feature) + cards.length) % cards.length;
  cards[active].hidden = false;
  status.textContent = cards[active].querySelector("strong").innerText.replace(/\s+/g," ");
}));
mountParticleLogo(document.querySelector('.hero-logo'), { portal: document.body.classList.contains('immersive-page') });
const titles = document.querySelectorAll(".homepage-v2 .statement-text, .statement-text:not(:has(.statement-phrase)), #projects-title, #skills-title, #trusted-title, .footer-main h2:not(.footer-title)");
if (finePointer.matches && !reduced.matches) {
  for (const title of titles) {
    // Lettres repoussées par le curseur : x et y suivis par GSAP, qui les
    // compose avec les autres animations des mêmes lettres (entrée en yPercent,
    // lecture en opacité).
    const letters = splitTitle(title).chars.map(letter => ({
      letter,
      x: gsap.quickTo(letter, "x", { duration: .3, ease: "power3.out" }),
      y: gsap.quickTo(letter, "y", { duration: .3, ease: "power3.out" }),
    }));
    const reset = () => {
      for (const { x, y } of letters) {
        x(0);
        y(0);
      }
    };
    title.addEventListener("pointermove", event => {
      if (event.pointerType === "touch" || reduced.matches || !finePointer.matches) return;
      const reading = document.body.classList.contains("is-immersive");
      // Toutes les mesures d'abord, les écritures ensuite (au tick suivant).
      const offsets = letters.map(({ letter }) => {
        // Lettre du manifeste pas encore lue : elle ne bouge pas.
        if (reading && gsap.getProperty(letter, "opacity") < .5) return [0, 0];
        // Position au repos : on retire le décalage en cours.
        const rect = letter.getBoundingClientRect();
        const dx = event.clientX - rect.left - rect.width / 2 + gsap.getProperty(letter, "x");
        const dy = event.clientY - rect.top - rect.height / 2 + gsap.getProperty(letter, "y");
        const distance = Math.hypot(dx, dy);
        const pull = 15 * Math.max(0, 1 - distance / 120) ** 2 / Math.max(distance, 14);
        return [dx * pull, dy * pull];
      });
      letters.forEach(({ x, y }, index) => {
        x(offsets[index][0]);
        y(offsets[index][1]);
      });
    }, { passive: true });
    title.addEventListener("pointerleave", reset);
    reduced.addEventListener("change", reset);
    finePointer.addEventListener("change", reset);
  }
}
