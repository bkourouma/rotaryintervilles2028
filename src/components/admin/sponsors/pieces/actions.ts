"use server";

import { redirect } from "next/navigation";

import { annoncer, conclure } from "@/components/admin/conclure";
import type { EtatFormulaire } from "@/components/admin/etatFormulaire";
import { sessionRefusee } from "@/components/admin/garde";
import { FAITS_SUIVI } from "@/components/admin/sponsors/suivi/faits";
import { texte } from "@/components/admin/sponsors/suivi/logique";
import { CHEMIN_ENTREPRISES, lienEntreprise } from "@/components/admin/sponsors/chemins";
import { CONNEXION_EXPIREE } from "@/components/admin/url";
import { listerContreparties } from "@/server/sponsors/actions/contreparties";
import { lireEngagementSponsor } from "@/server/sponsors/actions/engagements";
import { retirerPieceSponsor } from "@/server/sponsors/actions/pieces";

import { type CiblePieces, estIdentifiantPiece, estJustificatif } from "./logique";

export async function retirerPiece(_: EtatFormulaire, formulaire: FormData) {
  const resultat = await retirerPieceSponsor(texte(formulaire, "pieceId"));
  return conclure(resultat, formulaire, FAITS_SUIVI["piece-retiree"]);
}

/** Après un envoi avec JavaScript : la pièce est bien sur la fiche, puis on l’annonce. */
export async function confirmerPiece(
  entrepriseId: string,
  cible: CiblePieces,
  pieceId: string,
): Promise<void> {
  const lues = estJustificatif(cible)
    ? await lireEngagementSponsor(entrepriseId)
    : await listerContreparties(entrepriseId);
  if (!lues.ok && sessionRefusee(lues)) redirect(CONNEXION_EXPIREE);

  let pieces: { id: string }[] = [];
  if (lues.ok && "versements" in lues) {
    pieces = lues.versements.flatMap((v) => v.justificatifs);
  } else if (lues.ok) {
    pieces = lues.contreparties.flatMap((c) => c.preuves);
  }
  await annoncer(
    estIdentifiantPiece(entrepriseId) ? lienEntreprise(entrepriseId) : CHEMIN_ENTREPRISES,
    pieces.some(({ id }) => id === pieceId)
      ? FAITS_SUIVI["piece-ajoutee"]
      : FAITS_SUIVI["piece-introuvable"],
  );
}
