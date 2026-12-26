"use server";

// Commandes des désinscriptions. Les droits sont vérifiés par les actions du moteur.
import {
  desabonnerContact,
  retablirContact,
} from "@/server/communication/actions/desinscriptions";

import { conclure } from "../../conclure";
import type { EtatFormulaire } from "../../etatFormulaire";
import { FAITS_DESINSCRIPTIONS } from "./faits";

const texte = (formulaire: FormData, nom: string): string => {
  const valeur = formulaire.get(nom);
  return typeof valeur === "string" ? valeur : "";
};

export async function soumettreDesabonnement(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await desabonnerContact({ contact: texte(formulaire, "contact") });
  return conclure(resultat, formulaire, FAITS_DESINSCRIPTIONS.desabonne, {
    conserver: ["contact"],
  });
}

export async function soumettreRetablissement(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await retablirContact({
    contact: texte(formulaire, "contact"),
    motif: texte(formulaire, "motif"),
  });
  return conclure(resultat, formulaire, FAITS_DESINSCRIPTIONS.retabli, {
    conserver: ["motif"],
  });
}
