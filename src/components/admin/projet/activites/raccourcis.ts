"use server";

// Point d’entrée PUBLIC, appelé par les formulaires des autres écrans (tableau de bord,
// commissions) : « voir les activités en retard », « voir les activités de la commission »…
import { redirect } from "next/navigation";

import { exigerCompte } from "../../garde";
import { nettoyerFiltres } from "./filtres";
import { memoriserFiltres } from "./memoriser";
import { CHEMINS_VUE } from "./vues";

/**
 * REMPLACE les filtres mémorisés par les champs reçus (`commission`, `statut`, `enRetard`,
 * `responsableId`, `periode`, tous facultatifs ; une valeur invalide est ignorée), puis ouvre
 * la liste.
 * `responsableId` retient les activités dont la personne est responsable OU participante.
 */
export async function voirActivites(formulaire: FormData): Promise<void> {
  const { acteur } = await exigerCompte();
  await memoriserFiltres(
    acteur,
    nettoyerFiltres({
      commission: formulaire.get("commission"),
      statut: formulaire.get("statut"),
      enRetard: formulaire.get("enRetard"),
      personne: formulaire.get("responsableId"),
      periode: formulaire.get("periode"),
    }),
  );
  redirect(CHEMINS_VUE.liste);
}
