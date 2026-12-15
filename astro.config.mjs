import { readFileSync } from 'node:fs';
import { defineConfig } from 'astro/config';

// Le site est servi depuis un sous-répertoire du lab (lab.agence-absolu.com/<slug>/).
// Le slug est le nom npm du projet. BASE_PATH surcharge au besoin
// (racine de domaine : BASE_PATH=/). Les chemins écrits depuis la racine
// passent par asset() (src/asset.ts) pour suivre cette base.
const { name } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  base: process.env.BASE_PATH || `/${name}/`,
  devToolbar: { enabled: false },
  output: 'static',
});
