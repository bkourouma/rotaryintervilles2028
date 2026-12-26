// Recherche et filtres des entreprises : un cookie, jamais l’adresse (un terme cherché peut être
// un nom). La valeur porte le compte : un autre compte du même appareil ne la relit pas.
// Module pur ; l’écriture passe par `memoriser.ts`, la lecture par `memorisation.ts`.
import { apostrophes } from "@/components/admin/format";
import {
  ETAPES_SPONSOR,
  type EtapeSponsor,
  LIBELLES_ETAPE_SPONSOR,
} from "@/server/sponsors/constantes";
import {
  FORMATS_INTERET,
  type FormatInteret,
  LIBELLES_FORMAT_INTERET,
} from "@/server/validation/constantes";

import { nettoyerTerme } from "../../recherche/memoire";

export const COOKIE_FILTRES_ENTREPRISES = "comite_filtres_sponsors_entreprises";

/** Effacés à la déconnexion (voir `../../cookiesAOublier.ts`). */
export const COOKIES_A_OUBLIER: readonly string[] = [COOKIE_FILTRES_ENTREPRISES];

export const LONGUEUR_MAX_SECTEUR = 80;

/** Les filtres de `listerEntreprises`, sans la pagination. */
export interface FiltresEntreprisesEcran {
  etape?: EtapeSponsor;
  format?: FormatInteret;
  porteurId?: string;
  secteur?: string;
  relanceDue?: boolean;
  recherche?: string;
}

const parmi = <T extends string>(valeurs: readonly T[], valeur: unknown): T | undefined =>
  valeurs.find((v) => v === valeur);

/** Ne garde que des valeurs que le moteur accepte : un filtre abîmé est ignoré, pas refusé. */
export function nettoyerFiltres(brut: Record<string, unknown>): FiltresEntreprisesEcran {
  const porteur = brut.porteurId;
  const secteur = nettoyerTerme(brut.secteur).slice(0, LONGUEUR_MAX_SECTEUR).trim();
  const lus: FiltresEntreprisesEcran = {
    etape: parmi(ETAPES_SPONSOR, brut.etape),
    format: parmi(FORMATS_INTERET, brut.format),
    porteurId:
      typeof porteur === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(porteur) ? porteur : undefined,
    secteur: secteur.length >= 2 ? secteur : undefined,
    relanceDue: brut.relanceDue === true || brut.relanceDue === "oui" || undefined,
    recherche: nettoyerTerme(brut.recherche) || undefined,
  };
  return Object.fromEntries(Object.entries(lus).filter(([, valeur]) => valeur !== undefined));
}

export function compterFiltres(filtres: FiltresEntreprisesEcran): number {
  return Object.keys(filtres).length;
}

/** Filtres du tableau par étape : toutes les étapes y sont, celle de la liste ne compte pas. */
export function sansEtape(filtres: FiltresEntreprisesEcran): FiltresEntreprisesEcran {
  const reste = { ...filtres };
  delete reste.etape;
  return reste;
}

/** Les filtres actifs, en toutes lettres. */
export function decrireFiltres(
  filtres: FiltresEntreprisesEcran,
  porteurs: readonly { id: string; nom: string }[],
): string[] {
  const { recherche, etape, format, porteurId, secteur, relanceDue } = filtres;
  return [
    recherche && `recherche «\u00A0${recherche}\u00A0»`,
    etape && `étape «\u00A0${LIBELLES_ETAPE_SPONSOR[etape]}\u00A0»`,
    format && `format «\u00A0${apostrophes(LIBELLES_FORMAT_INTERET[format])}\u00A0»`,
    porteurId &&
      `porteur\u00A0: ${porteurs.find(({ id }) => id === porteurId)?.nom ?? "compte sans accès"}`,
    secteur && `secteur «\u00A0${secteur}\u00A0»`,
    relanceDue && "relance due",
  ].filter((texte): texte is string => Boolean(texte));
}

export function ecrireFiltres(acteur: string, filtres: FiltresEntreprisesEcran): string {
  return JSON.stringify([acteur, filtres]);
}

/** Cookie absent, abîmé ou d’un autre compte : aucun filtre. */
export function relireFiltres(
  acteur: string,
  valeur: string | undefined,
): FiltresEntreprisesEcran {
  if (!valeur) return {};
  try {
    const lu: unknown = JSON.parse(valeur);
    if (!Array.isArray(lu) || lu[0] !== acteur) return {};
    const filtres: unknown = lu[1];
    return filtres && typeof filtres === "object"
      ? nettoyerFiltres(filtres as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}
