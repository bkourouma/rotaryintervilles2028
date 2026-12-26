// Liens d'un document vers une activité, un compte rendu ou une dépense. Le fichier n'est
// jamais copié, et le lien n'ouvre aucun droit.
import type { z } from "zod";

import { db } from "@/server/db";
import { exiger, type ParentPieceDroits } from "@/server/projet/droits";
import type { Profil } from "@/server/projet/profil";

import { peutDelierDocument, peutLierDocument } from "../droits";
import type { lienSchema } from "../validation/documents";
import { COLONNE_CIBLE, exigerCible } from "./cibles";
import { consigner, exigerDocument } from "./commun";

const LIBELLES_CIBLE = {
  activite: "activité",
  compteRendu: "compte rendu",
  depense: "dépense",
} as const;

/**
 * Libellé rendu aux écrans. Un document lié à une dépense est une référence : seul le
 * justificatif en pièce jointe compte pour l'approbation.
 */
export const libelleLien = (type: keyof typeof LIBELLES_CIBLE) =>
  type === "depense" ? "Document de référence (ne vaut pas justificatif)" : "Document lié";

type Lien = z.output<typeof lienSchema>;

/**
 * Dit pourquoi c'est refusé quand la cause est l'état de la dépense. La règle reste dans
 * `droits.ts` ; à n'appeler qu'après avoir vérifié que le compte voit document et cible.
 */
function motifDeRefus({ depense }: ParentPieceDroits): string | undefined {
  let etat: string | undefined;
  if (depense?.valideeParId) etat = "validée";
  if (depense?.statut === "PAYEE") etat = "payée";
  if (depense?.annuleeLe) etat = "annulée";
  return etat && `Cette dépense est ${etat}\u00A0: ses documents liés ne peuvent plus être modifiés.`;
}

/** Déjà lié : rien ne change. */
export async function lierDocument(
  { documentId, type, cibleId }: Lien,
  profil: Profil,
): Promise<{ id: string; libelle: string }> {
  return db.$transaction(async (tx) => {
    const document = await exigerDocument(tx, profil, documentId);
    const cible = await exigerCible(tx, profil, type, cibleId);
    exiger(peutLierDocument(profil, document, cible.parent), motifDeRefus(cible.parent));
    const critere = { documentId, [COLONNE_CIBLE[type]]: cibleId };
    const existant = await tx.lienDocument.findFirst({ where: critere, select: { id: true } });
    if (existant) return { ...existant, libelle: libelleLien(type) };
    const { id } = await tx.lienDocument.create({
      data: { ...critere, documentId, auteurId: profil.id },
    });
    await consigner(
      tx,
      document,
      "LIEN",
      profil.id,
      `Lien ajouté : ${LIBELLES_CIBLE[type]} ${cibleId}`,
    );
    return { id, libelle: libelleLien(type) };
  });
}

export async function delierDocument(
  { documentId, type, cibleId }: Lien,
  profil: Profil,
): Promise<{ documentId: string; libelle: string }> {
  return db.$transaction(async (tx) => {
    const document = await exigerDocument(tx, profil, documentId);
    const cible = await exigerCible(tx, profil, type, cibleId);
    exiger(peutDelierDocument(profil, document, cible.parent), motifDeRefus(cible.parent));
    const { count } = await tx.lienDocument.deleteMany({
      where: { documentId, [COLONNE_CIBLE[type]]: cibleId },
    });
    if (count) {
      await consigner(
        tx,
        document,
        "LIEN",
        profil.id,
        `Lien retiré : ${LIBELLES_CIBLE[type]} ${cibleId}`,
      );
    }
    return { documentId, libelle: libelleLien(type) };
  });
}
