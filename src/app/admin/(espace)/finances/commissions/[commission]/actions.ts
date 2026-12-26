"use server";

import { conclureLot } from "@/components/admin/documents/partage/conclure";
import type { EtatFormulaire } from "@/components/admin/etatFormulaire";
import {
  creerLigneBudget,
  modifierLigneBudget,
  supprimerLigneBudget,
} from "@/server/projet/actions/budget";

const SAISIES = ["libelle", "montantPrevuFcfa"] as const;

export async function ajouterLigne(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await creerLigneBudget({
    commission: formulaire.get("commission"),
    libelle: formulaire.get("libelle"),
    montantPrevuFcfa: formulaire.get("montantPrevuFcfa"),
  });
  return conclureLot(
    resultat,
    formulaire,
    {
      type: "succes",
      titre: "Ligne ajoutée",
      detail: "Les totaux sont à jour.",
    },
    { conserver: SAISIES },
  );
}

export async function modifierLigne(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await modifierLigneBudget({
    ligneId: formulaire.get("ligneId"),
    libelle: formulaire.get("libelle"),
    montantPrevuFcfa: formulaire.get("montantPrevuFcfa"),
  });
  return conclureLot(
    resultat,
    formulaire,
    {
      type: "succes",
      titre: "Ligne modifiée",
      detail: "Les totaux sont à jour.",
    },
    { conserver: SAISIES },
  );
}

export async function supprimerLigne(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await supprimerLigneBudget(formulaire.get("ligneId"));
  return conclureLot(resultat, formulaire, {
    type: "succes",
    titre: "Ligne supprimée",
    detail: "Elle ne compte plus dans le montant prévu.",
  });
}
