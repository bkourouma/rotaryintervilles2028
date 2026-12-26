"use server";

// Actions minces : le moteur vérifie la session et le rôle d’administrateur.
import { conclure } from "@/components/admin/conclure";
import type { EtatFormulaire } from "@/components/admin/etatFormulaire";
import {
  changerOrdreAffichage,
  masquerProfil,
  reafficherProfil,
} from "@/server/profils/actions/profils";

import { FAITS_GESTION } from "./faits";

export async function masquer(_etat: EtatFormulaire, formulaire: FormData) {
  const resultat = await masquerProfil(formulaire.get("compteId"));
  return conclure(resultat, formulaire, FAITS_GESTION.masque);
}

export async function reafficher(_etat: EtatFormulaire, formulaire: FormData) {
  const resultat = await reafficherProfil(formulaire.get("compteId"));
  return conclure(resultat, formulaire, FAITS_GESTION.reaffiche);
}

export async function ordonner(_etat: EtatFormulaire, formulaire: FormData) {
  const resultat = await changerOrdreAffichage({
    compteId: formulaire.get("compteId"),
    ordre: formulaire.get("ordre"),
  });
  return conclure(resultat, formulaire, FAITS_GESTION.ordre, { conserver: ["ordre"] });
}
