"use server";

// Actions des écrans Dépôt, Fiche et Corbeille. Chacune appelle le moteur, qui revérifie la
// session et les droits.
import { redirect } from "next/navigation";

import type { EtatFormulaire } from "@/components/admin/etatFormulaire";
import { exigerCompte, sessionRefusee } from "@/components/admin/garde";
import { CONNEXION_EXPIREE } from "@/components/admin/url";
import {
  changerStatutDocument,
  changerVisibiliteDocument,
  deplacerDocument,
  modifierDocument,
  purgerDocument,
  restaurerDocument,
  restaurerVersion,
  supprimerDocument,
} from "@/server/documents/actions/documents";
import { delierDocument, lierDocument } from "@/server/documents/actions/liens";
import { detailDocument } from "@/server/documents/actions/lectures";

import { annoncerEt, conclureLot } from "../partage/conclure";
import { CHEMIN_CORBEILLE, CHEMIN_DOCUMENTS, lienFiche, lireDestination } from "./affichage";

const texte = (formulaire: FormData, nom: string) => {
  const valeur = formulaire.get(nom);
  return typeof valeur === "string" ? valeur : "";
};

const succes = (titre: string, detail: string) => ({ type: "succes" as const, titre, detail });

/** Après un envoi : on relit, et l’on n’annonce que ce qui vient de ce compte. */
async function lireEnvoi(id: string) {
  const { acteur } = await exigerCompte();
  if (typeof id !== "string") redirect(CHEMIN_DOCUMENTS);
  const resultat = await detailDocument(id);
  if (!resultat.ok) {
    if (sessionRefusee(resultat)) redirect(CONNEXION_EXPIREE);
    // Absent ou invisible, sans distinction et sans titre.
    return annoncerEt(CHEMIN_DOCUMENTS, {
      type: "erreur",
      titre: "Document introuvable",
      detail: "Ce document n’existe pas, ou votre compte ne permet pas de le consulter.",
    });
  }
  return { acteur, document: resultat.document };
}

export async function confirmerDepot(id: string): Promise<void> {
  const { acteur, document } = await lireEnvoi(id);
  if (document.auteur.id !== acteur) redirect(CHEMIN_DOCUMENTS);
  await annoncerEt(
    lienFiche(document.id),
    succes("Document déposé", "Il est enregistré comme brouillon."),
  );
}

export async function confirmerVersion(documentId: string): Promise<void> {
  const { acteur, document } = await lireEnvoi(documentId);
  const [derniere] = document.versions;
  if (derniere?.auteur.id !== acteur) redirect(lienFiche(document.id));
  await annoncerEt(
    lienFiche(document.id),
    succes("Nouvelle version ajoutée", `La version ${derniere.numero} est la version courante.`),
  );
}

export async function soumettreInfos(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await modifierDocument({
    id: texte(formulaire, "id"),
    titre: texte(formulaire, "titre"),
    description: texte(formulaire, "description"),
  });
  return conclureLot(
    resultat,
    formulaire,
    succes("Document modifié", "Le titre et la description sont à jour."),
    { conserver: ["titre", "description"] },
  );
}

export async function soumettreDeplacement(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const { espace, dossierId } = lireDestination(texte(formulaire, "destination"));
  const change = espace !== texte(formulaire, "espaceActuel");
  const resultat = await deplacerDocument({
    id: texte(formulaire, "id"),
    espace,
    dossierId,
    visibilite: change ? texte(formulaire, "visibilite") : "",
  });
  return conclureLot(
    resultat,
    formulaire,
    succes("Document déplacé", "Il est rangé à son nouvel emplacement."),
  );
}

export async function soumettreStatut(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await changerStatutDocument({
    id: texte(formulaire, "id"),
    statut: texte(formulaire, "statut"),
  });
  return conclureLot(
    resultat,
    formulaire,
    succes("Statut changé", "Le nouveau statut est enregistré."),
  );
}

export async function soumettreVisibilite(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const visibilite = texte(formulaire, "visibilite");
  const resultat = await changerVisibiliteDocument({
    id: texte(formulaire, "id"),
    visibilite,
    // Les personnes cochées ne comptent que pour « Personnes désignées ».
    acces:
      visibilite === "RESTREINT"
        ? formulaire.getAll("acces").filter((v): v is string => typeof v === "string")
        : undefined,
  });
  return conclureLot(
    resultat,
    formulaire,
    succes("Visibilité enregistrée", "Les accès au document sont à jour."),
  );
}

export async function soumettreReprise(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const numero = texte(formulaire, "numero");
  const resultat = await restaurerVersion({ documentId: texte(formulaire, "id"), numero });
  return conclureLot(resultat, formulaire, ({ numero: nouveau }) =>
    succes("Version reprise", `La version ${numero} est reprise en version ${nouveau}.`),
  );
}

function lien(formulaire: FormData) {
  return {
    documentId: texte(formulaire, "id"),
    type: texte(formulaire, "type"),
    cibleId: texte(formulaire, "cibleId"),
  };
}

export async function soumettreLien(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await lierDocument(lien(formulaire));
  return conclureLot(
    resultat,
    formulaire,
    succes(
      "Lien ajouté",
      "Le document est une référence de la dépense\u00A0: il ne vaut pas justificatif.",
    ),
  );
}

export async function soumettreDeliaison(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await delierDocument(lien(formulaire));
  return conclureLot(resultat, formulaire, succes("Lien retiré", "Le document reste en place."));
}

export async function soumettreSuppression(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await supprimerDocument(texte(formulaire, "id"));
  return conclureLot(
    resultat,
    formulaire,
    succes("Document mis à la corbeille", "Il peut être restauré pendant le délai affiché."),
    { destination: CHEMIN_CORBEILLE },
  );
}

export async function soumettreRestauration(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await restaurerDocument(texte(formulaire, "id"));
  return conclureLot(
    resultat,
    formulaire,
    succes("Document restauré", "Il est de nouveau dans la bibliothèque."),
    { destination: ({ id }) => lienFiche(id) },
  );
}

export async function soumettrePurge(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  if (texte(formulaire, "irreversible") !== "on") {
    return {
      erreurs: {
        irreversible: ["Cochez la case pour confirmer que la suppression est irréversible."],
      },
    };
  }
  const resultat = await purgerDocument(texte(formulaire, "id"));
  return conclureLot(resultat, formulaire, ({ fichiersNonEffaces }) =>
    succes(
      "Document supprimé définitivement",
      fichiersNonEffaces > 0
        ? "Un fichier n’a pas pu être effacé du disque\u00A0: prévenez l’administrateur technique."
        : "Ses fichiers ont été effacés.",
    ),
  );
}
