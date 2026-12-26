/** Emplacements dessinés sur un plan (coordonnées dans Decouvrir.module.css). */
export const PLACES_PAR_PLAN = 8;

/**
 * Répartit les lieux en plans successifs, sans en perdre : chaque plan reprend les mêmes
 * emplacements. Renvoie toujours au moins un plan, même vide.
 */
export function decouperEnPlans<T>(lieux: readonly T[], places = PLACES_PAR_PLAN): T[][] {
  const nombre = Math.max(1, Math.ceil(lieux.length / places));
  return Array.from({ length: nombre }, (_, rang) =>
    lieux.slice(rang * places, (rang + 1) * places),
  );
}
