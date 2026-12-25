"use server";

// Chaque export est un point d'entrée public : l'entrée est toujours validée.
import { enregistrerDossier, type DossierCree } from "@/server/inscriptions/creation";
import { limiter } from "@/server/debit";
import { executerAction } from "@/server/inscriptions/executer";
import { modifierFormule } from "@/server/inscriptions/formule";
import {
  consulterInscription,
  type VueInscription,
} from "@/server/inscriptions/recherche";
import type { Resultat } from "@/server/types";
import {
  changementFormuleSchema,
  dossierSchema,
  rechercheSchema,
} from "@/server/validation/inscription";

export async function creerDossier(entree: unknown): Promise<Resultat<DossierCree>> {
  return executerAction(
    "creerDossier",
    dossierSchema,
    entree,
    limiter("dossier", enregistrerDossier),
  );
}

export async function retrouverInscription(
  entree: unknown,
): Promise<Resultat<VueInscription>> {
  return executerAction(
    "retrouverInscription",
    rechercheSchema,
    entree,
    limiter("suivi", consulterInscription),
  );
}

export async function changerFormule(entree: unknown): Promise<Resultat<DossierCree>> {
  return executerAction(
    "changerFormule",
    changementFormuleSchema,
    entree,
    limiter("formule", modifierFormule),
  );
}
