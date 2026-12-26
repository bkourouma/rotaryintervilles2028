"use server";

// Actions des écrans de dépenses. Session et droits sont vérifiés par le moteur, à chaque fois.
import { redirect } from "next/navigation";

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
import { lirePiecesJointes, supprimerPieceJointe } from "@/server/projet/actions/pieces-jointes";
import { profilConnecte } from "@/server/projet/profil";
import type { Resultat } from "@/server/types";

import { annoncerEt, conclureLot } from "../../documents/partage/conclure";
import { CHEMIN_DEPENSES, empreinteDepense, estIdentifiant, lienDepense } from "./logique";

const CHAMPS = ["ligneId", "libelle", "montantFcfa", "date", "beneficiaire"] as const;

const texte = (formulaire: FormData, nom: string) => {
  const valeur = formulaire.get(nom);
  return typeof valeur === "string" ? valeur : "";
};

const saisie = (formulaire: FormData) =>
  Object.fromEntries(CHAMPS.map((champ) => [champ, texte(formulaire, champ)]));

/** Page d’arrivée d’une action sur une dépense ; la liste si l’identifiant est fantaisiste. */
const fiche = (id: string) => (estIdentifiant(id) ? lienDepense(id) : CHEMIN_DEPENSES);

/**
 * Refus sans champ à corriger : la page est relue avec l’état du moment (la dépense a pu
 * changer entre-temps) et le message s’affiche en tête, avec ou sans JavaScript.
 */
async function refuser(id: string, resultat: Resultat): Promise<never> {
  if (sessionRefusee(resultat)) redirect(CONNEXION_EXPIREE);
  const messages = resultat.ok ? [] : Object.values(resultat.erreurs).flat();
  return annoncerEt(fiche(id), {
    type: "erreur",
    titre: "L’action n’a pas été faite",
    detail: messages.map(apostrophes).join(" "),
  });
}

const ENREGISTREE = {
  type: "succes",
  titre: "Dépense enregistrée",
  detail: "Elle attend son approbation. Vous pouvez y joindre un justificatif ci-dessous.",
} as const;

export async function creerDepense(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await saisirDepense(saisie(formulaire));
  return conclureLot(resultat, formulaire, ENREGISTREE, {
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
  const inchangee = apres?.ok && empreinteDepense(apres, []) === empreinteDepense(avant, []);
  return conclureLot(
    resultat,
    formulaire,
    inchangee
      ? {
          type: "information",
          titre: "Rien n’a changé",
          detail: "La dépense est restée identique\u00A0: les approbations sont conservées.",
        }
      : {
          type: "succes",
          titre: "Dépense modifiée",
          detail: "Les approbations en cours ont été annulées s’il y en avait.",
        },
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
  if (empreinteDepense(depense, pieces.pieces) !== texte(formulaire, "empreinte")) {
    return annoncerEt(fiche(id), {
      type: "erreur",
      titre: "La dépense a changé",
      detail:
        "Elle a été modifiée depuis son affichage\u00A0: rien n’a été approuvé. Relisez-la, puis approuvez à nouveau.",
    });
  }
  const resultat = await validerDepense(id);
  if (!resultat.ok) return refuser(id, resultat);
  return annoncerEt(fiche(id), {
    type: "succes",
    titre: resultat.validee ? "Dépense approuvée" : "Première approbation enregistrée",
    detail: resultat.validee
      ? "Elle peut maintenant être marquée payée."
      : "Le montant dépasse le seuil\u00A0: un administrateur différent doit encore l’approuver.",
  });
}

export async function payerDepense(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const id = texte(formulaire, "depenseId");
  const resultat = await marquerDepensePayee(id);
  if (!resultat.ok) return refuser(id, resultat);
  return annoncerEt(fiche(id), {
    type: "succes",
    titre: "Dépense marquée payée",
    detail: "Le paiement est enregistré.",
  });
}

export async function annulerLaDepense(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const id = texte(formulaire, "depenseId");
  const resultat = await annulerDepense({ depenseId: id, motif: texte(formulaire, "motif") });
  if (!resultat.ok && !resultat.erreurs.motif) return refuser(id, resultat);
  return conclureLot(
    resultat,
    formulaire,
    {
      type: "succes",
      titre: "Dépense annulée",
      detail: "Elle reste consultable et ne compte plus dans les totaux.",
    },
    { conserver: ["motif"], destination: fiche(id) },
  );
}

export async function supprimerLaDepense(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const id = texte(formulaire, "depenseId");
  const resultat = await supprimerDepense(id);
  if (!resultat.ok) return refuser(id, resultat);
  return annoncerEt(CHEMIN_DEPENSES, {
    type: "succes",
    titre: "Dépense supprimée",
    detail: "Elle a été retirée de la liste et des totaux.",
  });
}

export async function retirerJustificatif(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const id = texte(formulaire, "depenseId");
  const resultat = await supprimerPieceJointe(texte(formulaire, "pieceId"));
  if (!resultat.ok) return refuser(id, resultat);
  return annoncerEt(fiche(id), {
    type: "succes",
    titre: "Justificatif retiré",
    detail: "Les approbations en cours ont été annulées s’il y en avait.",
  });
}

/** Après un envoi : vérifie que la pièce existe et vient de ce compte, puis l’annonce. */
export async function confirmerJustificatif(depenseId: string, pieceId: string): Promise<void> {
  const [profil, lues] = await Promise.all([
    profilConnecte(),
    lirePiecesJointes({ depenseId }),
  ]);
  if (!profil) redirect(CONNEXION_EXPIREE);
  const recue =
    lues.ok && lues.pieces.some((p) => p.id === pieceId && p.auteur.id === profil.id);
  await annoncerEt(
    fiche(depenseId),
    recue
      ? {
          type: "succes",
          titre: "Justificatif ajouté",
          detail: "Il est joint à la dépense.",
        }
      : {
          type: "erreur",
          titre: "Justificatif introuvable",
          detail: "Vérifiez la liste des justificatifs, puis recommencez au besoin.",
        },
  );
}
