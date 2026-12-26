"use server";

// Commandes de la fiche d’un envoi. Les droits sont vérifiés par les actions du moteur.
import { annulerCampagne, reprendreEchecsCampagne } from "@/server/communication/actions/envois";

import { conclure } from "../../conclure";
import type { EtatFormulaire } from "../../etatFormulaire";
import { FAITS_ENVOIS } from "./faits";

const texte = (formulaire: FormData, nom: string): string => {
  const valeur = formulaire.get(nom);
  return typeof valeur === "string" ? valeur : "";
};

export async function soumettreAnnulation(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await annulerCampagne({
    campagneId: texte(formulaire, "campagneId"),
    motif: texte(formulaire, "motif"),
  });
  return conclure(resultat, formulaire, FAITS_ENVOIS.annule, { conserver: ["motif"] });
}

export async function soumettreReprise(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await reprendreEchecsCampagne({
    campagneId: texte(formulaire, "campagneId"),
    // Case décochée : absente du formulaire.
    inclureIssuesInconnues: formulaire.get("inclureIssuesInconnues") === "oui",
  });
  return conclure(resultat, formulaire, ({ repris }) =>
    repris > 0 ? FAITS_ENVOIS.repris(repris) : FAITS_ENVOIS["rien-a-reprendre"],
  );
}
