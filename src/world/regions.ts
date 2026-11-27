/**
 * Les six régions de l'archipel. Chaque région est une « cuvette » de ciel calme,
 * entourée de murailles de vent qui ne s'ouvrent qu'au réveil du sanctuaire précédent.
 */

export interface Palette {
  /** Ciel : zénith, horizon, halo du soleil. */
  zenith: number; horizon: number; sun: number;
  /** Mer de nuages : clair et ombre. */
  cloud: number; cloudShade: number;
  /** Îles : herbe, herbe claire, roche, dessous. */
  grass: number; grassLight: number; rock: number; under: number;
  /** Feuillage et accents (lumières, runes). */
  leaf: number; accent: number;
  /** Hauteur du soleil (0 = horizon, 1 = zénith) et brouillard. */
  sunHeight: number; fog: number;
}

export interface RegionDef {
  id: string;
  name: string;
  subtitle: string;
  cx: number; cz: number; radius: number;
  /** Hauteur de base des sommets d'îles (au-dessus de la mer de nuages, y = 0). */
  baseH: number;
  /** Vent dominant (direction en radians, vitesse m/s). */
  windDir: number; windSpeed: number;
  bells: number;
  /** Silhouette dominante des îles. */
  shape: 'prairie' | 'verger' | 'aiguilles' | 'lanternes' | 'recifs' | 'sommet';
  palette: Palette;
  /** Texte du sanctuaire réveillé. */
  lore: string;
}

export const REGIONS: readonly RegionDef[] = [
  {
    id: 'nid', name: 'Le Nid', subtitle: "Là où dorment les planeurs",
    cx: 0, cz: 0, radius: 430, baseH: 30, windDir: 0.4, windSpeed: 2, bells: 3, shape: 'prairie',
    palette: { zenith: 0x5d7fb8, horizon: 0xf6c99a, sun: 0xffe2b0, cloud: 0xfbe7d6, cloudShade: 0xb79bb0,
      grass: 0x86a85a, grassLight: 0xc4cf7a, rock: 0x9c8577, under: 0x5e4a52, leaf: 0x5f8a4a, accent: 0xffc46b, sunHeight: 0.12, fog: 0xf0c6a8 },
    lore: "Le premier sanctuaire respire de nouveau. Une rivière de vent s'élance vers l'est, vers les vergers que plus personne n'a vus fleurir.",
  },
  {
    id: 'vergers', name: 'Les Vergers suspendus', subtitle: 'Des fruits mûrissent au-dessus du vide',
    cx: 1100, cz: -300, radius: 450, baseH: 60, windDir: 1.2, windSpeed: 3, bells: 4, shape: 'verger',
    palette: { zenith: 0x4f8fd6, horizon: 0xcfe6f2, sun: 0xfff3d1, cloud: 0xffffff, cloudShade: 0xa9bfd8,
      grass: 0x7fb352, grassLight: 0xd8e27e, rock: 0xb39a83, under: 0x6b5a5a, leaf: 0xe98fa6, accent: 0xffd36e, sunHeight: 0.55, fog: 0xd9ecf5 },
    lore: "Les cerisiers volants se sont rouverts. On raconte que les premiers Porte-Vent semaient ici les graines du ciel.",
  },
  {
    id: 'harpes', name: 'Le Val des Harpes', subtitle: 'Le vent joue entre les aiguilles',
    cx: 1700, cz: 700, radius: 480, baseH: 90, windDir: 2.4, windSpeed: 4, bells: 4, shape: 'aiguilles',
    palette: { zenith: 0x3e78c2, horizon: 0xe8e2c8, sun: 0xfff0c0, cloud: 0xf7f1e3, cloudShade: 0x9fa7bd,
      grass: 0x8fa34f, grassLight: 0xcfc571, rock: 0xc7a98a, under: 0x6a5850, leaf: 0x6f9a52, accent: 0x9fe0ff, sunHeight: 0.75, fog: 0xe6e4d4 },
    lore: "Les aiguilles chantent à nouveau. Chaque rafale tire une note des grandes cordes tendues entre les pics.",
  },
  {
    id: 'lanternes', name: 'Les Mille Lanternes', subtitle: "Le soir tombe sur l'archipel",
    cx: 900, cz: 1500, radius: 450, baseH: 120, windDir: 3.6, windSpeed: 3, bells: 4, shape: 'lanternes',
    palette: { zenith: 0x3b3f7a, horizon: 0xf29a6b, sun: 0xffb27a, cloud: 0xf6b7a0, cloudShade: 0x7a5b8c,
      grass: 0x7a8c4c, grassLight: 0xc9a65e, rock: 0x9a7466, under: 0x4a3446, leaf: 0xc4673e, accent: 0xffb54d, sunHeight: 0.06, fog: 0xe39a86 },
    lore: "Une à une, les lanternes s'allument. Elles guidaient autrefois les planeurs égarés jusqu'au Sommet.",
  },
  {
    id: 'recifs', name: 'Les Récifs de Brume', subtitle: 'Des baleines de nuage passent sous les îles',
    cx: -200, cz: 1300, radius: 450, baseH: 150, windDir: 4.6, windSpeed: 4, bells: 4, shape: 'recifs',
    palette: { zenith: 0x1d2550, horizon: 0x7a6aa8, sun: 0xd9c6ff, cloud: 0xb7b4e0, cloudShade: 0x4d4a86,
      grass: 0x5e8a7a, grassLight: 0x8fc4b0, rock: 0x7f7aa0, under: 0x2f2b4e, leaf: 0x7fd1c0, accent: 0x9ff2ff, sunHeight: -0.05, fog: 0x6e65a0 },
    lore: "Les récifs s'illuminent de corail bleu. Au loin, la colonne du Sommet se met à tourner.",
  },
  {
    id: 'sommet', name: 'Le Sommet du Zéphyr', subtitle: "L'Œil attend au-dessus des étoiles",
    cx: -1100, cz: 600, radius: 500, baseH: 200, windDir: 5.6, windSpeed: 3, bells: 5, shape: 'sommet',
    palette: { zenith: 0x0b1030, horizon: 0x3f3a7a, sun: 0xbfe8ff, cloud: 0x8f9ad0, cloudShade: 0x2a2d5e,
      grass: 0x6f8fb0, grassLight: 0xbfd8ef, rock: 0x8a8fb8, under: 0x24234a, leaf: 0xa8d8ff, accent: 0xc8f4ff, sunHeight: -0.2, fog: 0x3a3f7a },
    lore: "L'archipel entier respire. Le Zéphyr ouvre son Œil.",
  },
];

/** Altitude de l'Œil du Zéphyr (fin de l'histoire). */
export const EYE = { x: -1100, y: 520, z: 600, radius: 22 };
