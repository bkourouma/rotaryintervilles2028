"use server";

// Recherche des listes. Chaque export est un point d'entrée PUBLIC : la session est vérifiée
// avant tout. Les termes vont dans un cookie, jamais dans l'adresse ni dans un journal.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { exigerCompte } from "../garde";
import { filtresConserves, lienListe } from "./filtres";
import {
  COOKIES_RECHERCHE,
  DUREE_RECHERCHE_S,
  ecrireTermes,
  nettoyerTerme,
  optionsRecherche,
  type Rubrique,
} from "./memoire";

async function memoriser(rubrique: Rubrique, formulaire: FormData, effacer: boolean) {
  await exigerCompte();
  const termes = {
    recherche: effacer ? "" : nettoyerTerme(formulaire.get("recherche")),
    club: effacer ? "" : nettoyerTerme(formulaire.get("club")),
  };
  const vide = !termes.recherche && !termes.club;
  (await cookies()).set(
    COOKIES_RECHERCHE[rubrique],
    vide ? "" : ecrireTermes(termes),
    optionsRecherche(vide ? 0 : DUREE_RECHERCHE_S, process.env.NODE_ENV === "production"),
  );
  // Retour à la première page, filtres gardés (ils sont relus dans des listes fermées).
  redirect(lienListe(rubrique, filtresConserves(rubrique, Object.fromEntries(
    [...formulaire].filter((paire): paire is [string, string] => typeof paire[1] === "string"),
  ))));
}

export async function rechercherDossiers(formulaire: FormData): Promise<void> {
  await memoriser("dossiers", formulaire, false);
}

export async function effacerRechercheDossiers(formulaire: FormData): Promise<void> {
  await memoriser("dossiers", formulaire, true);
}

export async function rechercherClubs(formulaire: FormData): Promise<void> {
  await memoriser("clubs", formulaire, false);
}

export async function effacerRechercheClubs(formulaire: FormData): Promise<void> {
  await memoriser("clubs", formulaire, true);
}
