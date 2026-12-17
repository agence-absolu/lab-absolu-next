import { portalParticle } from './portal-particle';

// Onde qui précède le cercle de homepage-v2, commune aux billes du
// logo (particle-logo.js) et au reste du hero (hero-wave.js). « scale » est
// l'échelle d'affichage du logo.
// Tout part de zéro au rayon initial du point, pour démarrer sans à-coup. La
// largeur suit celle du logo : sur mobile, l'onde le couvrirait sinon presque
// en entier. Elle garde un minimum, pour ne pas hacher les textes. La hauteur
// reste proportionnée à la portée : plus raide, la surface se replierait sur
// elle-même. Elle ne sert qu'au reste du hero : les billes restent à plat.
export function portalWave(radius, scale) {
  const growth = Math.max(0, radius - portalParticle.radius * scale);
  const spread = Math.max(.4, scale);
  const reach = Math.min(growth * 4, 260 * spread + radius * .5);
  return { reach, strength: Math.min(1, growth / (50 * spread)), height: reach * .065 };
}
