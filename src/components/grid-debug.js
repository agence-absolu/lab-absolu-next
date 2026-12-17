// Grille de mise en page en superposition, pour contrôler les alignements.
// Ctrl + G ou Cmd + G l'affiche ou la masque ; le choix est retenu d'une visite
// à l'autre. Repris des autres sites de l'agence (longevity, monde-de-noe).
export default class GridDebug {
  #grid = document.createElement('div');
  #storageKey = 'show-grid';
  #isVisible = localStorage.getItem(this.#storageKey) === 'true';

  constructor() {
    this.#grid.classList.add('GridDebug');
    this.#grid.setAttribute('aria-hidden', 'true');
    document.body.append(this.#grid);
    this.#toggle();
    this.#listenKeyboard();
  }

  #listenKeyboard() {
    document.addEventListener('keydown', event => {
      if (!(event.ctrlKey || event.metaKey) || event.code !== 'KeyG') return;
      event.preventDefault();
      this.#isVisible = !this.#isVisible;
      localStorage.setItem(this.#storageKey, `${this.#isVisible}`);
      this.#toggle();
    });
  }

  #toggle() {
    this.#grid.style.opacity = this.#isVisible ? '1' : '0';
  }
}
