// Geste à reprendre après une action : gardé hors des composants, que la redirection remonte.
const DUREE_MS = 10_000;

interface Reprise {
  cible: string;
  signature: string;
  expiration: number;
}

const reprises = new Map<string, Reprise>();

export function retenirReprise(
  cle: string,
  cible: string,
  signature: string,
  maintenant = Date.now(),
): void {
  reprises.set(cle, { cible, signature, expiration: maintenant + DUREE_MS });
}

/**
 * Sélecteur à refocaliser, une seule fois, quand la liste a changé depuis le geste. Une liste
 * inchangée (refus, envoi en cours) laisse le geste en attente.
 */
export function repriseAttendue(
  cle: string,
  signature: string,
  maintenant = Date.now(),
): string | null {
  const reprise = reprises.get(cle);
  if (!reprise) return null;
  if (reprise.expiration <= maintenant) {
    reprises.delete(cle);
    return null;
  }
  if (reprise.signature === signature) return null;
  reprises.delete(cle);
  return reprise.cible;
}
