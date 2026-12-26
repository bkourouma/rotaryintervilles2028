"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer par
// `ecritureSponsoring` ou `lectureSponsoring`.
import { ecritureSponsoring, lectureSponsoring, type Resultat } from "../action";
import * as engagements from "../engagements";
import * as schemas from "../validation/engagements";

export async function lireEngagementSponsor(
  entrepriseId: unknown,
): Promise<Resultat<engagements.SuiviEngagement>> {
  return lectureSponsoring(
    schemas.entrepriseIdSchema,
    entrepriseId,
    engagements.lire,
    "entrepriseId",
  );
}

export async function definirEngagementSponsor(
  entree: unknown,
): Promise<Resultat<{ id: string }>> {
  return ecritureSponsoring(schemas.engagementSchema, entree, engagements.definir);
}

export async function supprimerEngagementSponsor(
  entrepriseId: unknown,
): Promise<Resultat<{ id: string }>> {
  return ecritureSponsoring(
    schemas.entrepriseIdSchema,
    entrepriseId,
    engagements.supprimer,
    "entrepriseId",
  );
}

export async function planifierVersement(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureSponsoring(schemas.planificationVersementSchema, entree, engagements.planifier);
}

export async function modifierVersement(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureSponsoring(schemas.modificationVersementSchema, entree, engagements.modifier);
}

export async function supprimerVersement(
  versementId: unknown,
): Promise<Resultat<{ id: string }>> {
  return ecritureSponsoring(
    schemas.versementIdSchema,
    versementId,
    engagements.supprimerVersement,
    "versementId",
  );
}

export async function saisirReceptionVersement(
  entree: unknown,
): Promise<Resultat<{ id: string }>> {
  return ecritureSponsoring(schemas.receptionSchema, entree, engagements.saisirReception);
}

/** `empreinte` facultative : refus si le versement a changé depuis sa lecture. */
export async function validerVersement(
  versementId: unknown,
  empreinte?: unknown,
): Promise<Resultat<{ id: string }>> {
  return ecritureSponsoring(
    schemas.validationVersementSchema,
    { versementId, empreinte },
    (donnees, profil) => engagements.valider(donnees.versementId, profil, donnees.empreinte),
  );
}

export async function annulerVersement(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureSponsoring(schemas.annulationVersementSchema, entree, engagements.annuler);
}
