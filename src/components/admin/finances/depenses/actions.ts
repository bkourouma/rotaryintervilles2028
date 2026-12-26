"use server";

// Actions des écrans de dépenses. Session et droits sont vérifiés par le moteur, à chaque fois.
import { redirect } from "next/navigation";

import { annoncer, conclure } from "@/components/admin/conclure";
import type { EtatFormulaire } from "@/components/admin/etatFormulaire";
import { apostrophes } from "@/components/admin/format";
import { sessionRefusee } from "@/components/admin/garde";
import { CONNEXION_EXPIREE } from "@/components/admin/url";
import {
  annulerDepense,
  detailDepense,
  marquerDepensePayee,
  modifierDepense,
  saisirDepense,
  supprimerDepense,
  validerDepense,
} from "@/server/projet/actions/budget";
import {
  lirePiecesJointes,
  supprimerPieceJointe,
} from "@/server/projet/actions/pieces-jointes";
import { profilConnecte } from "@/server/projet/profil";
import type { Resultat } from "@/server/types";

import { FAITS_FINANCES } from "../faits";
import {
  CHEMIN_DEPENSES,
  empreinteDepense,
  estIdentifiant,
  lienDepense,
} from "./logique";

const CHAMPS = [
  "ligneId",
  "libelle",
  "montantFcfa",
  "date",
  "beneficiaire",
] as const;

const texte = (formulaire: FormData, nom: string) => {
  const valeur = formulaire.get(nom);
  return typeof valeur === "string" ? valeur : "";
};

const saisie = (formulaire: FormData) =>
  Object.fromEntries(CHAMPS.map((champ) => [champ, texte(formulaire, champ)]));

/** Page d’arrivée d’une action sur une dépense ; la liste si l’identifiant est fantaisiste. */
const fiche = (id: string) =>
  estIdentifiant(id) ? lienDepense(id) : CHEMIN_DEPENSES;

/**
 * Refus sans champ à corriger : la page est relue avec l’état du moment (la dépense a pu
 * changer entre-temps) et le message s’affiche en tête, avec ou sans JavaScript.
 */
async function refuser(id: string, resultat: Resultat): Promise<never> {
  if (sessionRefusee(resultat)) redirect(CONNEXION_EXPIREE);
  const messages = resultat.ok ? [] : Object.values(resultat.erreurs).flat();
  return annoncer(
    fiche(id),
    FAITS_FINANCES["action-refusee"](messages.map(apostrophes).join(" ")),
  );
}

export async function creerDepense(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await saisirDepense(saisie(formulaire));
  return conclure(resultat, formulaire, FAITS_FINANCES["depense-enregistree"], {
    conserver: CHAMPS,
    destination: ({ id }) => lienDepense(id),
  });
}

/** Saisie suivie de l’envoi d’un justificatif : rend l’identifiant, sans quitter la page. */
export async function creerDepenseSansQuitter(
  formulaire: FormData,
): Promise<{ id: string } | { erreurs: Record<string, string[]> }> {
  const resultat = await saisirDepense(saisie(formulaire));
  if (resultat.ok) return { id: resultat.id };
  if (sessionRefusee(resultat)) redirect(CONNEXION_EXPIREE);
  return { erreurs: resultat.erreurs };
}

export async function enregistrerDepense(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const depenseId = texte(formulaire, "depenseId");
  const champs = saisie(formulaire);
  const avant = await detailDepense(depenseId);
  if (!avant.ok) return refuser(depenseId, avant);
  const resultat = await modifierDepense({ depenseId, ...champs });
  if (!resultat.ok && !CHAMPS.some((champ) => resultat.erreurs[champ])) {
    return refuser(depenseId, resultat);
  }
  const apres = resultat.ok ? await detailDepense(depenseId) : null;
  const inchangee =
    apres?.ok && empreinteDepense(apres, []) === empreinteDepense(avant, []);
  return conclure(
    resultat,
    formulaire,
    inchangee
      ? FAITS_FINANCES["depense-inchangee"]
      : FAITS_FINANCES["depense-modifiee"],
    { conserver: CHAMPS, destination: fiche(depenseId) },
  );
}

export async function approuverDepense(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const id = texte(formulaire, "depenseId");
  const [depense, pieces] = await Promise.all([
    detailDepense(id),
    lirePiecesJointes({ depenseId: id }),
  ]);
  if (!depense.ok) return refuser(id, depense);
  if (!pieces.ok) return refuser(id, pieces);
  if (
    empreinteDepense(depense, pieces.pieces) !== texte(formulaire, "empreinte")
  ) {
    return annoncer(fiche(id), FAITS_FINANCES["depense-changee"]);
  }
  const resultat = await validerDepense(id);
  if (!resultat.ok) return refuser(id, resultat);
  return annoncer(
    fiche(id),
    resultat.validee
      ? FAITS_FINANCES["depense-approuvee"]
      : FAITS_FINANCES["premiere-approbation"],
  );
}

export async function payerDepense(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const id = texte(formulaire, "depenseId");
  const resultat = await marquerDepensePayee(id);
  if (!resultat.ok) return refuser(id, resultat);
  return annoncer(fiche(id), FAITS_FINANCES["depense-payee"]);
}

export async function annulerLaDepense(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const id = texte(formulaire, "depenseId");
  const resultat = await annulerDepense({
    depenseId: id,
    motif: texte(formulaire, "motif"),
  });
  if (!resultat.ok && !resultat.erreurs.motif) return refuser(id, resultat);
  return conclure(resultat, formulaire, FAITS_FINANCES["depense-annulee"], {
    conserver: ["motif"],
    destination: fiche(id),
  });
}

export async function supprimerLaDepense(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const id = texte(formulaire, "depenseId");
  const resultat = await supprimerDepense(id);
  if (!resultat.ok) return refuser(id, resultat);
  return annoncer(CHEMIN_DEPENSES, FAITS_FINANCES["depense-supprimee"]);
}

export async function retirerJustificatif(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const id = texte(formulaire, "depenseId");
  const resultat = await supprimerPieceJointe(texte(formulaire, "pieceId"));
  if (!resultat.ok) return refuser(id, resultat);
  return annoncer(fiche(id), FAITS_FINANCES["justificatif-retire"]);
}

/** Après un envoi : vérifie que la pièce existe et vient de ce compte, puis l’annonce. */
export async function confirmerJustificatif(
  depenseId: string,
  pieceId: string,
): Promise<void> {
  const [profil, lues] = await Promise.all([
    profilConnecte(),
    lirePiecesJointes({ depenseId }),
  ]);
  if (!profil) redirect(CONNEXION_EXPIREE);
  const recue =
    lues.ok &&
    lues.pieces.some((p) => p.id === pieceId && p.auteur.id === profil.id);
  await annoncer(
    fiche(depenseId),
    recue
      ? FAITS_FINANCES["justificatif-ajoute"]
      : FAITS_FINANCES["justificatif-introuvable"],
  );
}
