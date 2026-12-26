"use server";

// Actions minces : le moteur vérifie la session et les droits à chaque appel.
import { annoncer, conclure } from "@/components/admin/conclure";
import type { EtatFormulaire } from "@/components/admin/etatFormulaire";
import {
  modifierMonProfil,
  modifierProfilMembre,
  retirerMaPhoto,
  retirerPhotoMembre,
} from "@/server/profils/actions/profils";

import { CHAMPS_PROFIL, lireFormulaire } from "./affichage";
import { pageEdition } from "./chemins";
import { FAITS_EDITION } from "./faits";
import { faitApresEcriture, lireFicheDe } from "./suite";

/** Compte d’un autre, désigné par le formulaire ; absent : le sien. */
const compteVise = (formulaire: FormData) =>
  String(formulaire.get("compteId") ?? "") || undefined;

export async function enregistrerProfil(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const compteId = compteVise(formulaire);
  const saisies = lireFormulaire(formulaire);
  const resultat = compteId
    ? await modifierProfilMembre({ compteId, ...saisies })
    : await modifierMonProfil(saisies);
  const fait = resultat.ok
    ? await faitApresEcriture("enregistre", compteId)
    : FAITS_EDITION.enregistre;
  return conclure(resultat, formulaire, fait, { conserver: CHAMPS_PROFIL });
}

export async function retirerPhoto(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const compteId = compteVise(formulaire);
  const resultat = compteId ? await retirerPhotoMembre(compteId) : await retirerMaPhoto();
  return conclure(resultat, formulaire, FAITS_EDITION["photo-retiree"]);
}

/** Après l’envoi par la route du contrat : annonce seulement si la photo est bien en place. */
export async function confirmerPhoto(compteId: string | undefined, photoId: string): Promise<void> {
  const fiche = await lireFicheDe(compteId);
  if (fiche?.photoId !== photoId) return;
  await annoncer(pageEdition(compteId), await faitApresEcriture("photo", compteId));
}
