/** Ce que fait le bouton retour du téléphone. */
export type ActionRetour = 'quitter' | 'titre' | 'pause' | 'reprendre';

/** Ce que voit le joueur au moment d'appuyer sur retour. */
export interface EtatRetour {
  ecran: 'titre' | 'recit' | 'jeu' | 'pause' | 'fin';
}

/**
 * Bouton retour : en vol, il ouvre la pause (jamais de sortie accidentelle en plein ciel) ; en pause,
 * il reprend le vol ; le récit et l'épilogue ramènent au titre ; au titre, il quitte l'appli.
 */
export function actionRetour(e: EtatRetour): ActionRetour {
  switch (e.ecran) {
    case 'titre': return 'quitter';
    case 'jeu': return 'pause';
    case 'pause': return 'reprendre';
    default: return 'titre';
  }
}
