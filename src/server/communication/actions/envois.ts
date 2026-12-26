"use server";

// Envois d'une campagne. Chaque fonction exportée ici est un point d'entrée PUBLIC : elle
// doit passer par `ecritureProjet` ou `lectureProjet`.
import { ecritureProjet, lectureProjet, type Resultat } from "@/server/projet/action";

import * as essais from "../campagnes/essai";
import * as lancement from "../campagnes/lancement";
import * as liens from "../campagnes/liens";
import {
  annulationCampagneSchema,
  campagneIdSchema,
  destinataireIdSchema,
  lancementCampagneSchema,
  repriseEchecsSchema,
} from "../validation/campagnes";

export async function lancerCampagne(entree: unknown): Promise<Resultat<lancement.Lancement>> {
  return ecritureProjet(lancementCampagneSchema, entree, lancement.lancer);
}

export async function annulerCampagne(entree: unknown): Promise<Resultat> {
  return ecritureProjet(annulationCampagneSchema, entree, lancement.annuler);
}

export async function reprendreEchecsCampagne(
  entree: unknown,
): Promise<Resultat<{ repris: number }>> {
  return ecritureProjet(repriseEchecsSchema, entree, lancement.reprendreEchecs);
}

export async function envoyerEssaiCampagne(campagneId: unknown): Promise<Resultat<essais.Essai>> {
  return lectureProjet(campagneIdSchema, campagneId, essais.envoyerEssai, "campagneId");
}

export async function produireLienWhatsApp(
  destinataireId: unknown,
): Promise<Resultat<{ lien: string }>> {
  return lectureProjet(destinataireIdSchema, destinataireId, liens.produireLien, "destinataireId");
}

export async function marquerEnvoye(destinataireId: unknown): Promise<Resultat> {
  return ecritureProjet(
    destinataireIdSchema,
    destinataireId,
    liens.marquerEnvoye,
    "destinataireId",
  );
}

/** WhatsApp par lien : clôt la ligne, `ECHEC` avec `erreur` = `NUMERO_INJOIGNABLE`. */
export async function signalerNumeroInjoignable(destinataireId: unknown): Promise<Resultat> {
  return ecritureProjet(
    destinataireIdSchema,
    destinataireId,
    liens.signalerInjoignable,
    "destinataireId",
  );
}
