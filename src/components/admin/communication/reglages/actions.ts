"use server";

// Habilitations « communication ». Les droits sont vérifiés par les actions du moteur.
import {
  accorderCommunication,
  retirerCommunication,
} from "@/server/communication/actions/habilitations";

import { conclure } from "../../conclure";
import type { EtatFormulaire } from "../../etatFormulaire";
import { FAITS_REGLAGES } from "./faits";

const compte = (formulaire: FormData): string => String(formulaire.get("compteId") ?? "");

export async function soumettreHabilitation(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await accorderCommunication(compte(formulaire));
  return conclure(resultat, formulaire, FAITS_REGLAGES.accordee);
}

export async function soumettreRetrait(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await retirerCommunication(compte(formulaire));
  return conclure(resultat, formulaire, FAITS_REGLAGES.retiree);
}
