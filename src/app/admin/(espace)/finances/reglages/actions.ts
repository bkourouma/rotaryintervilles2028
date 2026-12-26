"use server";

import { conclure } from "@/components/admin/conclure";
import type { EtatFormulaire } from "@/components/admin/etatFormulaire";
import { FAITS_FINANCES } from "@/components/admin/finances/faits";
import {
  accorderTresorerie,
  retirerTresorerie,
} from "@/server/projet/actions/appartenances";
import { reglerSeuilApprobation } from "@/server/projet/actions/budget";

export async function enregistrerSeuil(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await reglerSeuilApprobation({
    seuilFcfa: formulaire.get("seuilFcfa"),
  });
  return conclure(
    resultat,
    formulaire,
    ({ seuilFcfa }) => FAITS_FINANCES["seuil-enregistre"](seuilFcfa),
    { conserver: ["seuilFcfa"] },
  );
}

export async function accorder(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await accorderTresorerie(formulaire.get("compteId"));
  return conclure(resultat, formulaire, FAITS_FINANCES["tresorerie-accordee"]);
}

export async function retirer(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await retirerTresorerie(formulaire.get("compteId"));
  return conclure(resultat, formulaire, FAITS_FINANCES["tresorerie-retiree"]);
}
