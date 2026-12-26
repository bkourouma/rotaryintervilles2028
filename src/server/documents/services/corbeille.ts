// Corbeille : mise à la corbeille réversible, restauration, suppression définitive.
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { ajouterJours, aujourdhui, formaterJour } from "@/server/projet/dates";
import { exiger, exigerVisible } from "@/server/projet/droits";
import type { Profil } from "@/server/projet/profil";
import { effacerFichier } from "@/server/projet/stockage";

import { JOURS_AVANT_PURGE, JOURS_CORBEILLE } from "../constantes";
import {
  peutPurgerDocument,
  peutRestaurerDocument,
  peutSupprimerDocument,
  peutVoirEnCorbeille,
} from "../droits";
import {
  CHAMPS_DOCUMENT,
  consigner,
  exigerDocument,
  MESSAGES_DOCUMENT,
  type Tx,
} from "./commun";

export async function supprimerDocument(id: string, profil: Profil): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const document = await exigerDocument(tx, profil, id);
    exiger(peutSupprimerDocument(profil, document));
    await tx.document.update({
      where: { id },
      data: { supprimeLe: new Date(), supprimeParId: profil.id },
    });
    await consigner(tx, document, "SUPPRESSION", profil.id);
    return { id };
  });
}

async function exigerEnCorbeille(tx: Tx, profil: Profil, id: string) {
  const document = await tx.document.findUnique({ where: { id }, select: CHAMPS_DOCUMENT });
  return exigerVisible(
    document,
    (d) => peutVoirEnCorbeille(profil, d),
    MESSAGES_DOCUMENT.INTROUVABLE,
  );
}

export async function restaurerDocument(id: string, profil: Profil): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const document = await exigerEnCorbeille(tx, profil, id);
    // Le droit d'abord (au jour de la suppression, donc dans le délai), puis le délai.
    exiger(peutRestaurerDocument(profil, document, aujourdhui(document.supprimeLe!)));
    if (!peutRestaurerDocument(profil, document)) {
      throw new ErreurMetier(
        `Le délai de restauration de ${JOURS_CORBEILLE} jours est dépassé.`,
      );
    }
    await tx.document.update({
      where: { id },
      data: { supprimeLe: null, supprimeParId: null },
    });
    await consigner(tx, document, "RESTAURATION", profil.id);
    return { id };
  });
}

/**
 * Supprime le document, ses versions et les fichiers qu'aucune autre version n'utilise.
 * Le disque n'est touché qu'après la validation en base ; le journal est conservé.
 */
export async function purgerDocument(
  id: string,
  profil: Profil,
): Promise<{ id: string; fichiersEffaces: number; fichiersNonEffaces: number }> {
  const noms = await db.$transaction(async (tx) => {
    const document = await exigerEnCorbeille(tx, profil, id);
    // Le droit d'abord (à une date où le délai est forcément écoulé), puis le délai.
    exiger(peutPurgerDocument(profil, document, "9999-12-31"));
    if (!peutPurgerDocument(profil, document)) {
      const fin = ajouterJours(aujourdhui(document.supprimeLe!), JOURS_AVANT_PURGE);
      throw new ErreurMetier(
        `Ce document ne pourra être supprimé définitivement qu’après le ${formaterJour(fin)}.`,
      );
    }

    // Une version restaurée partage le fichier d'une autre : chaque fichier une seule fois.
    const versions = await tx.versionDocument.findMany({
      where: { documentId: id },
      select: { fichierId: true },
    });
    const fichierIds = [...new Set(versions.map(({ fichierId }) => fichierId))];
    await consigner(tx, document, "PURGE", profil.id, `${versions.length} version(s)`);
    await tx.versionDocument.deleteMany({ where: { documentId: id } });
    // Liens, étiquettes et accès suivent le document.
    await tx.document.delete({ where: { id } });
    const orphelins = await tx.fichierDocument.findMany({
      where: { id: { in: fichierIds }, versions: { none: {} } },
      select: { id: true, nomStockage: true },
    });
    await tx.fichierDocument.deleteMany({
      where: { id: { in: orphelins.map((fichier) => fichier.id) } },
    });
    return orphelins.map((fichier) => fichier.nomStockage);
  });

  const effaces = await Promise.all(noms.map(effacerFichier));
  const fichiersEffaces = effaces.filter(Boolean).length;
  return { id, fichiersEffaces, fichiersNonEffaces: noms.length - fichiersEffaces };
}
