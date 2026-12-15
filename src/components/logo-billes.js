import { mountParticleLogo } from './particle-logo';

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
    title.setAttribute("aria-label", title.getAttribute("aria-label") || title.innerText.replace(/\s+/g," ").trim());
    const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) {
      if (!walker.currentNode.parentElement.closest(".statement-punctuation, .expertises-point")) nodes.push(walker.currentNode);
    }
    const letters = [];
    for (const node of nodes) {
      const fragment = document.createDocumentFragment();
      for (const token of node.textContent.split(/(\s+)/).filter(Boolean)) {
        if (!token.trim()) {
          fragment.append(token);
          continue;
        }
        const word = document.createElement("span");
        word.className = "title-word";
        word.setAttribute("aria-hidden", "true");
        for (const char of token) {
          const slot = document.createElement("span");
          const letter = document.createElement("span");
          letter.className = "title-letter";
          letter.textContent = char;
          slot.append(letter);
          word.append(slot);
          letters.push({slot, letter, token: node.parentElement.closest(".statement-token")});
        }
        fragment.append(word);
      }
      node.replaceWith(fragment);
    }
    const reset = () => {
      for (const {letter} of letters) {
        letter.style.removeProperty("--letter-x");
        letter.style.removeProperty("--letter-y");
      }
    };
    title.addEventListener("pointermove", event => {
      if (event.pointerType === "touch" || reduced.matches || !finePointer.matches) return;
      const offsets = letters.map(({slot, token}) => {
        if (token && !token.classList.contains("is-read") && document.body.classList.contains("is-immersive")) return [0, 0];
        const rect = slot.getBoundingClientRect();
        const dx = event.clientX - rect.left - rect.width / 2;
        const dy = event.clientY - rect.top - rect.height / 2;
        const distance = Math.hypot(dx,dy);
        const pull = 15 * Math.max(0,1 - distance / 120) ** 2 / Math.max(distance,14);
        return [dx * pull,dy * pull];
      });
      letters.forEach(({letter}, index) => {
        const [x,y] = offsets[index];
        letter.style.setProperty("--letter-x", x + "px");
        letter.style.setProperty("--letter-y", y + "px");
      });
    }, {passive:true});
    title.addEventListener("pointerleave", reset);
    reduced.addEventListener("change", reset);
    finePointer.addEventListener("change", reset);
  }
}
