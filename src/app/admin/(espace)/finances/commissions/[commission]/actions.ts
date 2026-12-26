"use server";

import { conclure } from "@/components/admin/conclure";
import type { EtatFormulaire } from "@/components/admin/etatFormulaire";
import { FAITS_FINANCES } from "@/components/admin/finances/faits";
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
  return conclure(resultat, formulaire, FAITS_FINANCES["ligne-ajoutee"], {
    conserver: SAISIES,
  });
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
  return conclure(resultat, formulaire, FAITS_FINANCES["ligne-modifiee"], {
    conserver: SAISIES,
  });
}

export async function supprimerLigne(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await supprimerLigneBudget(formulaire.get("ligneId"));
  return conclure(resultat, formulaire, FAITS_FINANCES["ligne-supprimee"]);
}
