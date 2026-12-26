"use server";

// Actions des recettes et des prévisions. Session, droits et validation : le moteur.
import { conclure } from "@/components/admin/conclure";
import type { EtatFormulaire } from "@/components/admin/etatFormulaire";
import { refusCsv } from "@/components/admin/finances/budget/importation";
import {
  creerPrevision,
  importerPrevisions,
  modifierPrevision,
  supprimerPrevision,
} from "@/server/budget/actions/previsions";
import {
  annulerRecette,
  modifierRecette,
  saisirRecette,
  supprimerRecette,
  validerRecette,
} from "@/server/budget/actions/recettes";

import { FAITS_RECETTES } from "./faits";
import { lireRecette } from "./lecture";
import {
  CHEMIN_PREVISIONS,
  CHEMIN_RECETTES,
  empreinteRecette,
  lireCible,
} from "./logique";

const CHAMPS = ["categorieId", "libelle", "montantFcfa", "date"] as const;
const CHAMPS_FACULTATIFS = ["documentId", "depenseRembourseeId"] as const;

const texte = (formulaire: FormData, nom: string): string => {
  const valeur = formulaire.get(nom);
  return typeof valeur === "string" ? valeur : "";
};

/** Un champ absent du formulaire n’est pas envoyé : à la modification, il reste inchangé. */
function saisie(formulaire: FormData): Record<string, string> {
  return Object.fromEntries(
    [...CHAMPS, ...CHAMPS_FACULTATIFS.filter((c) => formulaire.has(c))].map(
      (champ) => [champ, texte(formulaire, champ)],
    ),
  );
}

const CONSERVES = [...CHAMPS, ...CHAMPS_FACULTATIFS];

export async function saisir(_: EtatFormulaire, formulaire: FormData) {
  const resultat = await saisirRecette(saisie(formulaire));
  return conclure(resultat, formulaire, FAITS_RECETTES.saisie, {
    conserver: CONSERVES,
    destination: CHEMIN_RECETTES,
  });
}

export async function modifier(_: EtatFormulaire, formulaire: FormData) {
  const resultat = await modifierRecette({
    recetteId: texte(formulaire, "recetteId"),
    ...saisie(formulaire),
  });
  return conclure(resultat, formulaire, FAITS_RECETTES.modifiee, {
    conserver: CONSERVES,
    destination: CHEMIN_RECETTES,
  });
}

export async function valider(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const recetteId = texte(formulaire, "recetteId");
  // Introuvable ou déjà close : le moteur dit pourquoi.
  const actuelle = await lireRecette(recetteId, "EN_ATTENTE");
  if (actuelle && empreinteRecette(actuelle) !== texte(formulaire, "empreinte")) {
    return {
      erreurs: {
        _global: [
          "La recette a été modifiée depuis son affichage\u00A0: rien n’a été validé. Actualisez la page, relisez-la, puis validez.",
        ],
      },
    };
  }
  const resultat = await validerRecette({ recetteId });
  return conclure(resultat, formulaire, FAITS_RECETTES.validee);
}

export async function supprimer(_: EtatFormulaire, formulaire: FormData) {
  const resultat = await supprimerRecette({
    recetteId: texte(formulaire, "recetteId"),
  });
  return conclure(resultat, formulaire, FAITS_RECETTES.supprimee);
}

export async function annuler(_: EtatFormulaire, formulaire: FormData) {
  const resultat = await annulerRecette({
    recetteId: texte(formulaire, "recetteId"),
    motif: texte(formulaire, "motif"),
  });
  return conclure(resultat, formulaire, FAITS_RECETTES.annulee, {
    conserver: ["motif"],
  });
}

export async function ajouterPrevision(_: EtatFormulaire, formulaire: FormData) {
  const resultat = await creerPrevision({
    ...lireCible(texte(formulaire, "cible")),
    libelle: texte(formulaire, "libelle"),
    montantPrevuFcfa: texte(formulaire, "montantPrevuFcfa"),
  });
  return conclure(resultat, formulaire, FAITS_RECETTES["prevision-ajoutee"], {
    conserver: ["cible", "libelle", "montantPrevuFcfa"],
  });
}

export async function enregistrerPrevision(
  _: EtatFormulaire,
  formulaire: FormData,
) {
  const resultat = await modifierPrevision({
    previsionId: texte(formulaire, "previsionId"),
    // Le sponsoring n’a pas de champ libellé : le sien est imposé.
    ...(formulaire.has("libelle") && { libelle: texte(formulaire, "libelle") }),
    montantPrevuFcfa: texte(formulaire, "montantPrevuFcfa"),
  });
  return conclure(resultat, formulaire, FAITS_RECETTES["prevision-modifiee"], {
    conserver: ["libelle", "montantPrevuFcfa"],
  });
}

export async function retirerPrevision(_: EtatFormulaire, formulaire: FormData) {
  const resultat = await supprimerPrevision({
    previsionId: texte(formulaire, "previsionId"),
  });
  return conclure(resultat, formulaire, FAITS_RECETTES["prevision-supprimee"]);
}

export async function importerFichier(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const fichier = formulaire.get("fichier");
  if (!(fichier instanceof File) || !fichier.name) {
    return { erreurs: { contenu: ["Choisissez un fichier CSV."] } };
  }
  const refus = refusCsv(fichier.name, fichier.size);
  if (refus) return { erreurs: { contenu: [refus] } };

  const resultat = await importerPrevisions({ contenu: await fichier.text() });
  return conclure(
    resultat,
    formulaire,
    ({ creees, ignorees }) =>
      FAITS_RECETTES["import-termine"](creees, ignorees),
    // Ce formulaire n’envoie pas de champ `retour`.
    { destination: CHEMIN_PREVISIONS },
  );
}
