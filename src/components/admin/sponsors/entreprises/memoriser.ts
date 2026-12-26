"use server";

// Recherche et filtres des entreprises. Chaque export est un point d’entrée PUBLIC : la session
// est vérifiée avant tout. Rien n’est lu ici ; les pages refusent un compte non habilité.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { exigerCompte } from "../../garde";
import { DUREE_RECHERCHE_S, optionsRecherche } from "../../recherche/memoire";
import { CHEMIN_ENTREPRISES, CHEMIN_ETAPES } from "../chemins";
import {
  compterFiltres,
  COOKIE_FILTRES_ENTREPRISES,
  ecrireFiltres,
  type FiltresEntreprisesEcran,
  nettoyerFiltres,
  relireFiltres,
} from "./memoire";

async function poser(acteur: string, filtres: FiltresEntreprisesEcran) {
  const vide = compterFiltres(filtres) === 0;
  (await cookies()).set(
    COOKIE_FILTRES_ENTREPRISES,
    vide ? "" : ecrireFiltres(acteur, filtres),
    optionsRecherche(vide ? 0 : DUREE_RECHERCHE_S, process.env.NODE_ENV === "production"),
  );
}

/** Page d’arrivée : une liste fermée, jamais une adresse reçue. */
const retour = (formulaire: FormData) =>
  formulaire.get("vue") === "etapes" ? CHEMIN_ETAPES : CHEMIN_ENTREPRISES;

export async function rechercherEntreprises(formulaire: FormData): Promise<void> {
  const { acteur } = await exigerCompte();
  await poser(acteur, nettoyerFiltres(Object.fromEntries(formulaire)));
  redirect(retour(formulaire));
}

export async function effacerFiltresEntreprises(formulaire: FormData): Promise<void> {
  const { acteur } = await exigerCompte();
  await poser(acteur, {});
  redirect(retour(formulaire));
}

/** Depuis le tableau par étape : la liste, sur une étape, avec les mêmes autres filtres. */
export async function voirEtapeEnListe(formulaire: FormData): Promise<void> {
  const { acteur } = await exigerCompte();
  const gardes = relireFiltres(acteur, (await cookies()).get(COOKIE_FILTRES_ENTREPRISES)?.value);
  await poser(
    acteur,
    nettoyerFiltres({ ...gardes, etape: formulaire.get("etape") }),
  );
  redirect(CHEMIN_ENTREPRISES);
}
