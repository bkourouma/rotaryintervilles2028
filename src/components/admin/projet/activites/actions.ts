"use server";

// Filtres des activités. Chaque export est un point d’entrée PUBLIC : la session est vérifiée
// avant tout. Les filtres vont dans un cookie, jamais dans l’adresse ni dans un journal.
import { redirect } from "next/navigation";

import { CHAMP_RETOUR } from "../../etatFormulaire";
import { exigerCompte } from "../../garde";
import { nettoyerFiltres } from "./filtres";
import { filtresMemorises, memoriserFiltres } from "./memoriser";
import { CHEMINS_VUE, retourVue } from "./vues";

/** Remplace tous les filtres par ceux du formulaire. */
export async function appliquerFiltres(formulaire: FormData): Promise<void> {
  const { acteur } = await exigerCompte();
  await memoriserFiltres(acteur, nettoyerFiltres(Object.fromEntries(formulaire)));
  redirect(retourVue(formulaire.get(CHAMP_RETOUR)));
}

export async function effacerFiltres(formulaire: FormData): Promise<void> {
  const { acteur } = await exigerCompte();
  await memoriserFiltres(acteur, {});
  redirect(retourVue(formulaire.get(CHAMP_RETOUR)));
}

/** « Mes activités » et « En retard » : pose ou retire ce seul filtre, garde les autres. */
export async function basculerFiltre(formulaire: FormData): Promise<void> {
  const { acteur } = await exigerCompte();
  const filtres = await filtresMemorises(acteur);
  if (formulaire.get("bascule") === "enRetard") {
    filtres.enRetard = filtres.enRetard ? undefined : true;
  } else {
    filtres.personne = filtres.personne === acteur ? undefined : acteur;
  }
  await memoriserFiltres(acteur, nettoyerFiltres({ ...filtres }));
  redirect(retourVue(formulaire.get(CHAMP_RETOUR)));
}

/** Du bas d’une colonne du tableau à la liste complète de ce statut, autres filtres gardés. */
export async function voirStatutEnListe(formulaire: FormData): Promise<void> {
  const { acteur } = await exigerCompte();
  const filtres = await filtresMemorises(acteur);
  await memoriserFiltres(
    acteur,
    nettoyerFiltres({ ...filtres, statut: formulaire.get("statut") }),
  );
  redirect(CHEMINS_VUE.liste);
}
