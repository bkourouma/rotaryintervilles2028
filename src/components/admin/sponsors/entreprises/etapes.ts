// Tableau par étape. Module pur.
import {
  ETAPES_SPONSOR,
  type EtapeSponsor,
  LIBELLES_ETAPE_SPONSOR,
} from "@/server/sponsors/constantes";

/** Fiches montrées par colonne ; la suite se lit dans la liste. */
export const PAR_COLONNE = 25;

export interface ColonneEtape<T> {
  etape: EtapeSponsor;
  libelle: string;
  /** Total compté par le moteur, au-delà des fiches montrées. */
  total: number;
  entreprises: T[];
}

/**
 * Une colonne par étape, vides comprises. `pages[i]` est la lecture de `ETAPES_SPONSOR[i]` :
 * une lecture par étape, pour que chaque total soit juste quel que soit le nombre de fiches.
 */
export function composerColonnes<T>(
  pages: readonly { elements: T[]; total: number }[],
): ColonneEtape<T>[] {
  return ETAPES_SPONSOR.map((etape, rang) => ({
    etape,
    libelle: LIBELLES_ETAPE_SPONSOR[etape],
    total: pages[rang]?.total ?? 0,
    entreprises: pages[rang]?.elements ?? [],
  }));
}

/** Colonne ouverte sur téléphone : celle demandée, sinon la première qui a des entreprises. */
export function colonneOuverte(
  colonnes: readonly ColonneEtape<unknown>[],
  demandee: EtapeSponsor | undefined,
): EtapeSponsor {
  return demandee ?? colonnes.find(({ total }) => total > 0)?.etape ?? "IDENTIFIE";
}
