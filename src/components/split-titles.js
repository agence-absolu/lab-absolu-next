import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(SplitText);

// Titres découpés en mots et en caractères, une seule fois pour toute la page :
// le manifeste (lecture puis sortie), « Ce que nous faisons » (entrée lettre à
// lettre) et les titres aux lettres repoussées par le curseur s'en servent.
// Le découpage se fait ici, au chargement du module et hors de tout
// gsap.matchMedia() : la remise à zéro d'un matchMedia annulerait sinon un
// découpage dont les autres scripts se servent encore.
const TITLES = [
  '.immersive-page .statement-text',
  '.statement-text:not(:has(.statement-phrase))',
  '#projects-title', '#skills-title', '#trusted-title',
  '.footer-main h2:not(.footer-title)',
].join(', ');

// Points finaux qui deviennent des points animés : jamais découpés.
const IGNORE = '.statement-punctuation, .expertises-point';

const splits = new Map();

export function splitTitle(element) {
  if (!element) return undefined;
  if (!splits.has(element)) {
    // Libellé lu par les lecteurs d'écran : innerText rend le <br> par un espace,
    // là où le libellé automatique de SplitText collerait les mots.
    if (!element.hasAttribute('aria-label')) {
      element.setAttribute('aria-label', element.innerText.replace(/\s+/g, ' ').trim());
    }
    splits.set(element, SplitText.create(element, {
      type: 'words,chars',
      tag: 'span',
      wordsClass: 'title-word',
      charsClass: 'title-letter',
      ignore: IGNORE,
      aria: 'none',
    }));
    splits.get(element).words.forEach(word => word.setAttribute('aria-hidden', 'true'));
  }
  return splits.get(element);
}

// Découpé même en mouvement réduit : l'affichage ne change pas, et un appel
// ultérieur depuis un matchMedia n'a jamais à créer le découpage lui-même.
document.querySelectorAll(TITLES).forEach(splitTitle);
