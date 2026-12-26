"use server";

// Formulaires des paiements et des annulations. Chaque export est un point d’entrée PUBLIC :
// il ne fait que convertir le formulaire et appeler l’action du moteur, qui vérifie la session.
import { revalidatePath } from "next/cache";

import {
  annulerParReference,
  refuserPaiement,
  reverifierPaiement,
  validerPaiement,
} from "@/server/actions/admin";
import { PRESTATAIRE_NON_CONFIGURE } from "@/server/paiement/comite";
import { PAIEMENT_DEJA_TRAITE } from "@/server/paiement/transitions";
import type { Resultat } from "@/server/types";
import type { StatutPaiement } from "@/server/validation/constantes";

import { annoncer, conclure } from "./conclure";
import { CHAMP_RETOUR, type EtatFormulaire } from "./etatFormulaire";
import type { FaitDeclare } from "./faits";
import { FAITS_INSCRIPTIONS } from "./faitsInscriptions";
import { cheminRetour } from "./url";

const CONSULTATION_INDISPONIBLE =
  "La consultation auprès du prestataire n'est pas configurée\u00A0: son état ne peut pas être lu.";

/**
 * Un autre membre a décidé entre-temps : la carte affichée est périmée et son formulaire
 * n’existera plus au prochain rendu. La page est relue et l’annonce en tête.
 */
async function signalerDejaTraite(resultat: Resultat, formulaire: FormData): Promise<void> {
  if (resultat.ok || !resultat.erreurs._global?.includes(PAIEMENT_DEJA_TRAITE)) return;
  revalidatePath("/admin", "layout");
  await annoncer(
    cheminRetour(formulaire.get(CHAMP_RETOUR)),
    FAITS_INSCRIPTIONS["paiement-deja-traite"],
  );
}

export async function soumettreValidation(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await validerPaiement(formulaire.get("paiementId"));
  await signalerDejaTraite(resultat, formulaire);
  return conclure(resultat, formulaire, FAITS_INSCRIPTIONS["paiement-valide"]);
}

export async function soumettreRefus(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await refuserPaiement(formulaire.get("paiementId"), formulaire.get("motif"));
  await signalerDejaTraite(resultat, formulaire);
  return conclure(resultat, formulaire, FAITS_INSCRIPTIONS["paiement-refuse"], {
    conserver: ["motif"],
  });
}

const FAIT_REVERIFICATION: Record<StatutPaiement, FaitDeclare> = {
  INITIE: FAITS_INSCRIPTIONS["paiement-reverifie-en-attente"],
  A_VERIFIER: FAITS_INSCRIPTIONS["paiement-reverifie-a-verifier"],
  CONFIRME: FAITS_INSCRIPTIONS["paiement-reverifie-confirme"],
  ECHOUE: FAITS_INSCRIPTIONS["paiement-reverifie-echoue"],
  ANNULE: FAITS_INSCRIPTIONS["paiement-reverifie"],
};

/** Le message du moteur nomme la plateforme : il est remplacé avant d’atteindre l’écran. */
function sansNomDePrestataire<R extends Resultat>(resultat: R): R {
  if (resultat.ok || !resultat.erreurs._global?.includes(PRESTATAIRE_NON_CONFIGURE)) return resultat;
  const _global = resultat.erreurs._global.map((message) =>
    message === PRESTATAIRE_NON_CONFIGURE ? CONSULTATION_INDISPONIBLE : message,
  );
  return { ...resultat, erreurs: { ...resultat.erreurs, _global } };
}

export async function soumettreReverification(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await reverifierPaiement(formulaire.get("paiementId"));
  return conclure(
    sansNomDePrestataire(resultat),
    formulaire,
    ({ statut }) => FAIT_REVERIFICATION[statut],
  );
}

export async function soumettreAnnulation(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await annulerParReference(
    formulaire.get("reference"),
    formulaire.get("motif"),
  );
  return conclure(resultat, formulaire, FAITS_INSCRIPTIONS["inscription-annulee"], {
    conserver: ["motif"],
  });
}
