"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer par
// `ecritureProjet` ou `lectureProjet`.
import { ecritureProjet, type Resultat } from "../action";
import { exiger, peutInitialiserJalons } from "../droits";
import { assurerJalonsFeuilleDeRoute } from "../jalons/feuilleDeRoute";
import * as gestion from "../jalons/gestion";
import * as schemas from "../validation/jalons";

/** Administrateur seul. `crees` vaut 0 si tout était déjà là. */
export async function initialiserJalons(): Promise<Resultat<{ crees: number }>> {
  return ecritureProjet(schemas.sansEntreeSchema, undefined, async (_, profil) => {
    exiger(peutInitialiserJalons(profil));
    return { crees: await assurerJalonsFeuilleDeRoute(profil.id) };
  });
}

export async function creerJalon(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(schemas.creationJalonSchema, entree, gestion.creerJalon);
}

export async function modifierJalon(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(schemas.modificationJalonSchema, entree, gestion.modifierJalon);
}

export async function changerStatutJalon(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(schemas.changementStatutJalonSchema, entree, gestion.changerStatutJalon);
}

export async function supprimerJalon(jalonId: unknown): Promise<Resultat> {
  return ecritureProjet(schemas.jalonIdSchema, jalonId, gestion.supprimerJalon, "jalonId");
}
