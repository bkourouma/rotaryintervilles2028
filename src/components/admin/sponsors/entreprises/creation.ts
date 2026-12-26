"use server";

// Point d’entrée PUBLIC : le moteur vérifie la session et l’habilitation.
import { creerEntreprise } from "@/server/sponsors/actions/entreprises";

import { conclure } from "../../conclure";
import type { EtatFormulaire } from "../../etatFormulaire";
import { exigerCompte } from "../../garde";
import { lienEntreprise } from "../chemins";
import { FAITS_ENTREPRISES } from "./faits";

const CHAMPS = [
  "raisonSociale",
  "nomPublic",
  "secteur",
  "siteWeb",
  "adresse",
  "origine",
  "porteurId",
  "notes",
] as const;

export async function soumettreEntreprise(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  await exigerCompte();
  const resultat = await creerEntreprise(
    Object.fromEntries(CHAMPS.map((champ) => [champ, formulaire.get(champ) || undefined])),
  );
  return conclure(resultat, formulaire, FAITS_ENTREPRISES.creee, {
    conserver: CHAMPS,
    destination: ({ id }) => lienEntreprise(id),
  });
}
