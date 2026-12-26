// Colonnes du tableau par statut. Module pur.
import {
  estClos,
  LIBELLES_STATUT_ACTIVITE,
  STATUTS_ACTIVITE,
  type StatutActivite,
} from "@/server/projet/constantes";
import type { ResumeActivite } from "@/server/projet/lectures/vues";

/** Cartes montrées par colonne ; la suite se lit dans la liste. */
export const PAR_COLONNE = 25;

export interface Colonne {
  statut: StatutActivite;
  libelle: string;
  total: number;
  activites: ResumeActivite[];
}

/** Une colonne par statut, vides comprises. Les closes : échéance la plus récente d’abord. */
export function repartir(
  activites: readonly ResumeActivite[],
  parColonne = PAR_COLONNE,
): Colonne[] {
  return STATUTS_ACTIVITE.map((statut) => {
    const toutes = activites.filter((activite) => activite.statut === statut);
    if (estClos(statut)) {
      toutes.sort((a, b) => (b.echeance ?? "").localeCompare(a.echeance ?? ""));
    }
    return {
      statut,
      libelle: LIBELLES_STATUT_ACTIVITE[statut],
      total: toutes.length,
      activites: toutes.slice(0, parColonne),
    };
  });
}

/** Colonne ouverte sur téléphone : celle demandée, sinon la première qui a des activités. */
export function colonneOuverte(
  colonnes: readonly Colonne[],
  demandee: StatutActivite | undefined,
): StatutActivite {
  return demandee ?? colonnes.find(({ total }) => total > 0)?.statut ?? "A_FAIRE";
}

/**
 * Le dépôt d’une carte enregistre-t-il aussitôt ? Non pour « Bloquée » (il faut un motif), ni
 * pour clore ou rouvrir (action en deux temps) : le contrôle explicite s’ouvre alors, prêt.
 */
export function depotDirect(de: StatutActivite, vers: StatutActivite): boolean {
  return vers !== "BLOQUEE" && !estClos(de) && !estClos(vers);
}
