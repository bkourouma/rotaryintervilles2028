// Mémoire des filtres : un cookie, lié au compte. Un autre compte ouvert ensuite sur le même
// téléphone n’en hérite pas. Appelé par les fichiers « use server » et par les pages.
import { createHash } from "node:crypto";

import { cookies } from "next/headers";

import { DUREE_RECHERCHE_S, optionsRecherche } from "../../recherche/memoire";
import { COOKIE_FILTRES } from "./cookies";
import { compterFiltres, type Filtres, nettoyerFiltres } from "./filtres";

export { COOKIE_FILTRES };

/** Empreinte du compte : le cookie ne porte ni nom, ni adresse, ni identifiant de session. */
const empreinte = (acteur: string) =>
  createHash("sha256").update(`filtres:${acteur}`).digest("hex").slice(0, 16);

export function ecrireFiltres(acteur: string, filtres: Filtres): string {
  return JSON.stringify([empreinte(acteur), filtres]);
}

/** Cookie absent, abîmé ou d’un autre compte : aucun filtre. */
export function relireFiltres(acteur: string, valeur: string | undefined): Filtres {
  if (!valeur) return {};
  try {
    const lu: unknown = JSON.parse(valeur);
    if (!Array.isArray(lu) || lu[0] !== empreinte(acteur)) return {};
    const filtres: unknown = lu[1];
    return filtres && typeof filtres === "object"
      ? nettoyerFiltres(filtres as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export async function filtresMemorises(acteur: string): Promise<Filtres> {
  return relireFiltres(acteur, (await cookies()).get(COOKIE_FILTRES)?.value);
}

export async function memoriserFiltres(acteur: string, filtres: Filtres): Promise<void> {
  const vide = compterFiltres(filtres) === 0;
  (await cookies()).set(
    COOKIE_FILTRES,
    vide ? "" : ecrireFiltres(acteur, filtres),
    optionsRecherche(vide ? 0 : DUREE_RECHERCHE_S, process.env.NODE_ENV === "production"),
  );
}
