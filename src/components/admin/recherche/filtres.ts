// Filtres des listes, lus dans l'adresse : seules des valeurs de listes fermées y vivent.
import {
  CODES_FORMULE,
  STATUTS_DOSSIER,
  TYPES_DOSSIER,
} from "@/server/validation/constantes";

import { construireLien, lireChoix, lirePage, type ParametresUrl } from "../url";
import type { Rubrique } from "./memoire";

export const TRIS = ["recents", "anciens", "nom", "montant"] as const;
export type Tri = (typeof TRIS)[number];
export const LIBELLES_TRI: Record<Tri, string> = {
  recents: "Plus récents",
  anciens: "Plus anciens",
  nom: "Nom du payeur (A à Z)",
  montant: "Montant le plus élevé",
};

export const CHEMINS: Record<Rubrique, string> = {
  dossiers: "/admin/dossiers",
  clubs: "/admin/clubs",
};

export function lireFiltresDossiers(parametres: ParametresUrl) {
  return {
    statut: lireChoix(parametres, "statut", STATUTS_DOSSIER),
    formule: lireChoix(parametres, "formule", CODES_FORMULE),
    typeDossier: lireChoix(parametres, "typeDossier", TYPES_DOSSIER),
    tri: lireChoix(parametres, "tri", TRIS) ?? "recents",
    page: lirePage(parametres),
  };
}

export function lireFiltresClubs(parametres: ParametresUrl) {
  return {
    statut: lireChoix(parametres, "statut", STATUTS_DOSSIER),
    page: lirePage(parametres),
  };
}

/** Filtres à reporter d'une adresse à l'autre, sans la page ni les valeurs par défaut. */
export function filtresConserves(
  rubrique: Rubrique,
  parametres: ParametresUrl,
): Record<string, string> {
  const lus: Record<string, string | undefined> =
    rubrique === "clubs"
      ? { statut: lireFiltresClubs(parametres).statut }
      : (() => {
          const { statut, formule, typeDossier, tri } = lireFiltresDossiers(parametres);
          return { statut, formule, typeDossier, tri: tri === "recents" ? undefined : tri };
        })();
  return Object.fromEntries(
    Object.entries(lus).filter((paire): paire is [string, string] => Boolean(paire[1])),
  );
}

export function lienListe(
  rubrique: Rubrique,
  conserves: Record<string, string>,
  page = 1,
): string {
  return construireLien(CHEMINS[rubrique], { ...conserves, page });
}
