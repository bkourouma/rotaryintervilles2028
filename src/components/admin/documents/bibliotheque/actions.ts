"use server";

// Recherche et dossiers de la bibliothèque. Chaque export est un point d’entrée PUBLIC : la
// session est vérifiée avant tout ; les droits le sont par le moteur.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import {
  creerDossier,
  deplacerDossier,
  renommerDossier,
  supprimerDossier,
} from "@/server/documents/actions/dossiers";

import { conclure } from "../../conclure";
import type { EtatFormulaire } from "../../etatFormulaire";
import { exigerCompte } from "../../garde";
import {
  DUREE_RECHERCHE_S,
  nettoyerTerme,
  optionsRecherche,
} from "../../recherche/memoire";
import { FAITS_DOCUMENTS } from "../faits";
import { lienEmplacement, lireDestination } from "./arbre";
import { filtresConserves, lienBibliotheque, lireFiltres } from "./filtres";
import { COOKIE_RECHERCHE_DOCUMENTS, ecrireRecherche } from "./memoire";

async function memoriser(
  formulaire: FormData,
  effacer: boolean,
): Promise<never> {
  const { acteur } = await exigerCompte();
  const terme = effacer ? "" : nettoyerTerme(formulaire.get("recherche"));
  (await cookies()).set(
    COOKIE_RECHERCHE_DOCUMENTS,
    terme ? ecrireRecherche(acteur, terme) : "",
    optionsRecherche(
      terme ? DUREE_RECHERCHE_S : 0,
      process.env.NODE_ENV === "production",
    ),
  );
  const recus = Object.fromEntries(
    [...formulaire].filter(
      (paire): paire is [string, string] => typeof paire[1] === "string",
    ),
  );
  // Retour à la première page, filtres gardés.
  redirect(lienBibliotheque(filtresConserves(lireFiltres(recus))));
}

export async function rechercherBibliotheque(
  formulaire: FormData,
): Promise<void> {
  await memoriser(formulaire, false);
}

export async function effacerRechercheBibliotheque(
  formulaire: FormData,
): Promise<void> {
  await memoriser(formulaire, true);
}

const texte = (formulaire: FormData, champ: string): string => {
  const valeur = formulaire.get(champ);
  return typeof valeur === "string" ? valeur : "";
};

export async function creerDossierAction(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  await exigerCompte();
  const resultat = await creerDossier({
    nom: texte(formulaire, "nom"),
    espace: texte(formulaire, "espace"),
    parentId: texte(formulaire, "parentId") || undefined,
  });
  return conclure(resultat, formulaire, FAITS_DOCUMENTS["dossier-cree"], {
    conserver: ["nom"],
  });
}

export async function renommerDossierAction(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  await exigerCompte();
  const resultat = await renommerDossier({
    id: texte(formulaire, "id"),
    nom: texte(formulaire, "nom"),
  });
  return conclure(resultat, formulaire, FAITS_DOCUMENTS["dossier-renomme"], {
    conserver: ["nom"],
  });
}

export async function deplacerDossierAction(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  await exigerCompte();
  const id = texte(formulaire, "id");
  const vers = lireDestination(formulaire.get("destination"));
  if (!vers) {
    return {
      erreurs: { destination: ["Choisissez une destination dans la liste."] },
      valeurs: {},
    };
  }
  const resultat = await deplacerDossier({ id, ...vers });
  return conclure(resultat, formulaire, FAITS_DOCUMENTS["dossier-deplace"], {
    conserver: ["destination"],
    destination: () => lienEmplacement(vers.espace, id),
  });
}

export async function supprimerDossierAction(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  await exigerCompte();
  const resultat = await supprimerDossier(texte(formulaire, "id"));
  // Page d’arrivée : le dossier parent, relu comme une destination pour rester dans l’espace.
  const parent = lireDestination(formulaire.get("parent"));
  return conclure(resultat, formulaire, FAITS_DOCUMENTS["dossier-supprime"], {
    destination: () =>
      parent
        ? lienEmplacement(parent.espace, parent.parentId)
        : "/admin/documents",
  });
}
