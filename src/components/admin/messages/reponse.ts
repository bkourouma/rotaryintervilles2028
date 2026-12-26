// Réponse à un message reçu, et repli des textes longs. Module pur.

/** Lien `mailto:` avec l’objet prérempli ; l’adresse et l’objet sont encodés. */
export function lienReponse(adresse: string, objet: string): string {
  const destinataire = encodeURIComponent(adresse).replace("%40", "@");
  return `mailto:${destinataire}?subject=${encodeURIComponent(objet)}`;
}

const LIGNES = 6;
/** Caractères par ligne à la mesure de lecture. */
const MESURE = 65;

/** Vrai si le texte dépasse environ six lignes de lecture. */
export function estLong(texte: string): boolean {
  const lignes = texte
    .split("\n")
    .reduce((somme, ligne) => somme + Math.max(1, Math.ceil(ligne.length / MESURE)), 0);
  return lignes > LIGNES;
}
