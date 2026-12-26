"use server";

// Actions des écrans Dépôt, Fiche et Corbeille. Chacune appelle le moteur, qui revérifie la
// session et les droits.
import { redirect } from "next/navigation";

import { annoncer, conclure } from "@/components/admin/conclure";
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

import { FAITS_DOCUMENTS } from "../faits";
import {
  CHEMIN_CORBEILLE,
  CHEMIN_DOCUMENTS,
  lienFiche,
  lireDestination,
} from "./affichage";

const texte = (formulaire: FormData, nom: string) => {
  const valeur = formulaire.get(nom);
  return typeof valeur === "string" ? valeur : "";
};

/** Après un envoi : on relit, et l’on n’annonce que ce qui vient de ce compte. */
async function lireEnvoi(id: string) {
  const { acteur } = await exigerCompte();
  if (typeof id !== "string") redirect(CHEMIN_DOCUMENTS);
  const resultat = await detailDocument(id);
  if (!resultat.ok) {
    if (sessionRefusee(resultat)) redirect(CONNEXION_EXPIREE);
    // Absent ou invisible, sans distinction et sans titre.
    return annoncer(CHEMIN_DOCUMENTS, FAITS_DOCUMENTS["document-introuvable"]);
  }
  return { acteur, document: resultat.document };
}

export async function confirmerDepot(id: string): Promise<void> {
  const { acteur, document } = await lireEnvoi(id);
  if (document.auteur.id !== acteur) redirect(CHEMIN_DOCUMENTS);
  await annoncer(lienFiche(document.id), FAITS_DOCUMENTS["document-depose"]);
}

export async function confirmerVersion(documentId: string): Promise<void> {
  const { acteur, document } = await lireEnvoi(documentId);
  const [derniere] = document.versions;
  if (derniere?.auteur.id !== acteur) redirect(lienFiche(document.id));
  await annoncer(
    lienFiche(document.id),
    FAITS_DOCUMENTS["version-ajoutee"](derniere.numero),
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
  return conclure(resultat, formulaire, FAITS_DOCUMENTS["document-modifie"], {
    conserver: ["titre", "description"],
  });
}

export async function soumettreDeplacement(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const { espace, dossierId } = lireDestination(
    texte(formulaire, "destination"),
  );
  const change = espace !== texte(formulaire, "espaceActuel");
  const resultat = await deplacerDocument({
    id: texte(formulaire, "id"),
    espace,
    dossierId,
    visibilite: change ? texte(formulaire, "visibilite") : "",
  });
  return conclure(resultat, formulaire, FAITS_DOCUMENTS["document-deplace"]);
}

export async function soumettreStatut(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await changerStatutDocument({
    id: texte(formulaire, "id"),
    statut: texte(formulaire, "statut"),
  });
  return conclure(resultat, formulaire, FAITS_DOCUMENTS["statut-change"]);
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
        ? formulaire
            .getAll("acces")
            .filter((v): v is string => typeof v === "string")
        : undefined,
  });
  return conclure(
    resultat,
    formulaire,
    FAITS_DOCUMENTS["visibilite-enregistree"],
  );
}

export async function soumettreReprise(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const numero = texte(formulaire, "numero");
  const resultat = await restaurerVersion({
    documentId: texte(formulaire, "id"),
    numero,
  });
  return conclure(resultat, formulaire, ({ numero: nouveau }) =>
    FAITS_DOCUMENTS["version-reprise"](numero, nouveau),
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
  return conclure(resultat, formulaire, FAITS_DOCUMENTS["lien-ajoute"]);
}

export async function soumettreDeliaison(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await delierDocument(lien(formulaire));
  return conclure(resultat, formulaire, FAITS_DOCUMENTS["lien-retire"]);
}

export async function soumettreSuppression(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await supprimerDocument(texte(formulaire, "id"));
  return conclure(
    resultat,
    formulaire,
    FAITS_DOCUMENTS["document-a-la-corbeille"],
    { destination: CHEMIN_CORBEILLE },
  );
}

export async function soumettreRestauration(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await restaurerDocument(texte(formulaire, "id"));
  return conclure(resultat, formulaire, FAITS_DOCUMENTS["document-restaure"], {
    destination: ({ id }) => lienFiche(id),
  });
}

export async function soumettrePurge(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  if (texte(formulaire, "irreversible") !== "on") {
    return {
      erreurs: {
        irreversible: [
          "Cochez la case pour confirmer que la suppression est irréversible.",
        ],
      },
    };
  }
  const resultat = await purgerDocument(texte(formulaire, "id"));
  return conclure(resultat, formulaire, ({ fichiersNonEffaces }) =>
    FAITS_DOCUMENTS["document-purge"](fichiersNonEffaces),
  );
}
