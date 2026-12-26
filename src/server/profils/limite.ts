// Limite d'envois de photos par compte, en mémoire (remise à zéro au redémarrage, propre à
// chaque instance). Les clés sont des comptes existants : la table reste petite.
export const ENVOIS_MAX = 20;
export const FENETRE_ENVOIS_MS = 10 * 60 * 1000;

const envois = new Map<string, number[]>();

/** Compte un envoi ; `false` si le seuil est atteint (un refus n'est pas compté). */
export function admettreEnvoi(compteId: string, maintenant = Date.now()): boolean {
  const recents = (envois.get(compteId) ?? []).filter(
    (date) => date > maintenant - FENETRE_ENVOIS_MS,
  );
  const admis = recents.length < ENVOIS_MAX;
  if (admis) recents.push(maintenant);
  envois.set(compteId, recents);
  return admis;
}

/** Réservé aux tests. */
export function reinitialiserEnvois(): void {
  envois.clear();
}
