// Recherche de l’annuaire : la saisie peut être un nom, elle n’entre jamais dans l’adresse.
// La valeur porte le compte : sur un appareil partagé, un autre compte ne la relit pas.
// Module pur ; l’écriture passe par `actions.ts`, la lecture par la page.
import { estCommission, type CommissionId } from "@/server/projet/referentiel";

import { nettoyerTerme } from "../../recherche/memoire";

export const COOKIE_RECHERCHE_ANNUAIRE = "comite_recherche_annuaire";

/** Effacés à la déconnexion (voir `../../cookiesAOublier.ts`). */
export const COOKIES_A_OUBLIER: readonly string[] = [COOKIE_RECHERCHE_ANNUAIRE];

export interface FiltresRecherche {
  nom: string;
  commission: CommissionId | "";
  club: string;
}

export const SANS_FILTRES: FiltresRecherche = { nom: "", commission: "", club: "" };

export function normaliserFiltres(
  nom: unknown,
  commission: unknown,
  club: unknown,
): FiltresRecherche {
  return {
    nom: nettoyerTerme(nom),
    commission: typeof commission === "string" && estCommission(commission) ? commission : "",
    club: nettoyerTerme(club),
  };
}

export function aDesFiltres({ nom, commission, club }: FiltresRecherche): boolean {
  return Boolean(nom || commission || club);
}

export function ecrireFiltres(acteur: string, { nom, commission, club }: FiltresRecherche): string {
  return JSON.stringify([acteur, nom, commission, club]);
}

/** Cookie absent, abîmé ou d’un autre compte : aucun filtre. */
export function lireFiltres(valeur: string | undefined, acteur: string): FiltresRecherche {
  if (!valeur) return SANS_FILTRES;
  try {
    const lu: unknown = JSON.parse(valeur);
    return Array.isArray(lu) && lu[0] === acteur
      ? normaliserFiltres(lu[1], lu[2], lu[3])
      : SANS_FILTRES;
  } catch {
    return SANS_FILTRES;
  }
}
