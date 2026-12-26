"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC.
import {
  avecProfilSponsoring,
  avecToutProfil,
  ecritureSponsoring,
  type Resultat,
} from "../action";
import * as tableau from "../tableau";
import * as schemas from "../validation/tableau";

export async function lireTableauSponsoring(): Promise<Resultat<tableau.TableauSponsoring>> {
  return avecProfilSponsoring(tableau.lireTableau);
}

/** Seule lecture du module ouverte à tout compte actif. */
export async function lireIndicateurSponsoring(): Promise<
  Resultat<tableau.IndicateurSponsoring>
> {
  return avecToutProfil(tableau.lireIndicateur);
}

export async function reglerObjectifSponsoring(
  entree: unknown,
): Promise<Resultat<{ objectifFcfa: number | null }>> {
  return ecritureSponsoring(schemas.objectifSchema, entree, tableau.reglerObjectif);
}
