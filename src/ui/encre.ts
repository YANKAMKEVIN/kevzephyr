/**
 * Couleurs de l'identité « cerf-volant et aquarelle » pour ce qui se dessine hors CSS (carte en
 * canvas 2D). Mêmes valeurs que les jetons de style.css (vérifié par tests/palette.test.ts).
 */
export const ENCRE = {
  papier: '#F6E9E4',
  corail: '#E88E7A',
  ciel: '#7DB7D9',
  ardoise: '#3B4A63',
  /** Carillon sonné sur la carte (corail, doublé d'une coche). */
  sonne: '#E88E7A',
  /** Carillon à sonner (blanc, rond vide). */
  aSonner: '#FFFFFF',
} as const;
