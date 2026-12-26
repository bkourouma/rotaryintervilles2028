"use server";

// Point d’entrée PUBLIC : le moteur vérifie la session et l’habilitation.
import { redirect } from "next/navigation";

import { importerEntreprises } from "@/server/sponsors/actions/import";
import type { BilanImportEntreprises } from "@/server/sponsors/entreprises/import";
import type { Erreurs } from "@/server/types";

import { annoncer } from "../../conclure";
import { exigerCompte, sessionRefusee } from "../../garde";
import { CONNEXION_EXPIREE } from "../../url";
import { CHEMIN_ENTREPRISES } from "../chemins";
import { FAITS_ENTREPRISES } from "./faits";
import { fichierChoisi, refusImport } from "./saisie";

export interface EtatImport {
  erreurs?: Erreurs;
  /** Texte collé, rendu au formulaire après un refus. */
  contenu?: string;
  /** Présent quand des doublons sont à signaler : ils restent sous les yeux. */
  bilan?: BilanImportEntreprises;
}

export async function soumettreImport(
  _etat: EtatImport,
  formulaire: FormData,
): Promise<EtatImport> {
  await exigerCompte();
  const fichier = fichierChoisi(formulaire.get("fichier"));
  const saisie = formulaire.get("contenu");
  const colle = typeof saisie === "string" ? saisie : "";
  const refus = refusImport(fichier, colle);
  if (refus) return { erreurs: { contenu: [refus] }, contenu: colle };

  const resultat = await importerEntreprises({
    contenu: fichier ? await fichier.text() : colle,
  });
  if (!resultat.ok) {
    if (sessionRefusee(resultat)) redirect(CONNEXION_EXPIREE);
    return { erreurs: resultat.erreurs, contenu: colle };
  }
  const { creees, contactsCrees, doublons } = resultat;
  if (doublons.length > 0) return { bilan: { creees, contactsCrees, doublons } };
  return annoncer(CHEMIN_ENTREPRISES, FAITS_ENTREPRISES.importe(creees, contactsCrees));
}
