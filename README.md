# Absolu Next

Homepage d’agence conçue autour d’un tableau d’ouverture original. Le décor photographique généré met en scène un curseur en acrylique ambré dans un atelier bleu. [Human MD](https://www.human-md.ai/) a servi de référence pour le décor pleine page et la transition vers la lecture.

## Lancement

```sh
npm ci
npm run dev
npm run check
npx playwright install chromium
npm test
```

Le build statique est généré dans `dist/` par `npm run build`. En lançant `npm run preview -- --port 4322`, les captures sont reproductibles avec `node qa/check.mjs`.

Astro prérend la page. Deux cadrages WebP servent le décor selon la largeur d’écran. GSAP anime le décor et les titres au pointeur ainsi que le raccord du showreel au scroll. Au survol ou au focus, l’index synchronise l’aperçu du projet. Les panneaux natifs synchronisent les schémas SVG. La navigation et les panneaux sont utilisables sans script. Les mouvements pilotés par script respectent la préférence de mouvement réduit.

Le showreel, les cas et le formulaire sont ceux d’Absolu. Les captures Chromium se trouvent dans `qa/`. Safari sur appareil physique et l’envoi réel du formulaire restent à vérifier.
