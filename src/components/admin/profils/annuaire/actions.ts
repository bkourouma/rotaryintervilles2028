"use server";

// Recherche de l’annuaire. Chaque export est un point d’entrée PUBLIC : la session est vérifiée
// avant tout ; les droits le sont par le moteur, à la lecture.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { exigerCompte } from "../../garde";
import { DUREE_RECHERCHE_S, optionsRecherche } from "../../recherche/memoire";
import { CHEMINS_PROFILS } from "../commun/chemins";
import {
  aDesFiltres,
  COOKIE_RECHERCHE_ANNUAIRE,
  ecrireFiltres,
  normaliserFiltres,
  SANS_FILTRES,
  type FiltresRecherche,
} from "./memoire";

async function memoriser(filtres: FiltresRecherche, acteur: string): Promise<never> {
  const garder = aDesFiltres(filtres);
  (await cookies()).set(
    COOKIE_RECHERCHE_ANNUAIRE,
    garder ? ecrireFiltres(acteur, filtres) : "",
    optionsRecherche(garder ? DUREE_RECHERCHE_S : 0, process.env.NODE_ENV === "production"),
  );
  redirect(CHEMINS_PROFILS.annuaire);
}

export async function rechercherAnnuaire(formulaire: FormData): Promise<void> {
  const { acteur } = await exigerCompte();
  await memoriser(
    normaliserFiltres(
      formulaire.get("nom"),
      formulaire.get("commission"),
      formulaire.get("club"),
    ),
    acteur,
  );
}

export async function effacerRechercheAnnuaire(): Promise<void> {
  const { acteur } = await exigerCompte();
  await memoriser(SANS_FILTRES, acteur);
}
