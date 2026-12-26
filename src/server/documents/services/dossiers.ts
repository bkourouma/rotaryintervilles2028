// Dossiers : un espace commun et un par commission, sous-dossiers libres.
import type { z } from "zod";

import { normaliser } from "@/server/admin/recherche";
import { db } from "@/server/db";
import { journaliser } from "@/server/journal";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { exiger, exigerVisible } from "@/server/projet/droits";
import type { Profil } from "@/server/projet/profil";

import {
  peutDeplacerDossier,
  peutModifierDossiers,
  peutSupprimerDossier,
  peutVoirEspace,
} from "../droits";
import type * as schemas from "../validation/dossiers";
import { consigner, MESSAGES_DOCUMENT, type Tx } from "./commun";

export const MESSAGES_DOSSIER = {
  NOM_PRIS: "Un dossier porte déjà ce nom à cet endroit.",
  CYCLE: "Un dossier ne peut pas être rangé dans lui-même ou dans l’un de ses sous-dossiers.",
  NON_VIDE: "Ce dossier n’est pas vide\u00A0: déplacez ou supprimez d’abord son contenu.",
  VISIBILITE_COMMISSION:
    "Des documents de ce dossier (corbeille comprise) sont réservés aux membres de la commission\u00A0: changez leur visibilité avant de le déplacer vers l’espace commun.",
} as const;

const nomEspace = (commission: string | null) => commission ?? "commun";

/** Ligne du journal d'audit, écrite dans la transaction de l'opération. */
async function tracer(
  tx: Tx,
  profil: Profil,
  action: "CREE" | "RENOMME" | "DEPLACE" | "SUPPRIME",
  id: string,
  details: string,
) {
  await journaliser(
    { acteur: profil.id, action: `DOSSIER_DOCUMENT_${action}`, cible: id, details },
    tx,
  );
}

async function exigerDossier(tx: Tx, profil: Profil, id: string) {
  const dossier = await tx.dossierDocument.findUnique({ where: { id } });
  return exigerVisible(
    dossier,
    (d) => peutVoirEspace(profil, d),
    MESSAGES_DOCUMENT.DOSSIER_INTROUVABLE,
  );
}

async function exigerParent(tx: Tx, parentId: string | null, commission: string | null) {
  if (!parentId) return;
  const parent = await tx.dossierDocument.findUnique({
    where: { id: parentId },
    select: { commission: true },
  });
  if (!parent || parent.commission !== commission) {
    throw new ErreurMetier(MESSAGES_DOCUMENT.DOSSIER_INTROUVABLE, "parentId");
  }
}

/** Sans tenir compte de la casse ni des accents. */
async function exigerNomLibre(
  tx: Tx,
  { nom, commission, parentId }: { nom: string; commission: string | null; parentId: string | null },
  saufId?: string,
) {
  const voisins = await tx.dossierDocument.findMany({
    where: { commission, parentId, ...(saufId && { id: { not: saufId } }) },
    select: { nom: true },
  });
  if (voisins.some((voisin) => normaliser(voisin.nom) === normaliser(nom))) {
    throw new ErreurMetier(MESSAGES_DOSSIER.NOM_PRIS, "nom");
  }
}

export async function creerDossier(
  donnees: z.output<typeof schemas.creationDossierSchema>,
  profil: Profil,
): Promise<{ id: string }> {
  const { nom, espace: commission } = donnees;
  const parentId = donnees.parentId ?? null;
  return db.$transaction(async (tx) => {
    exiger(peutModifierDossiers(profil, { commission }));
    await exigerParent(tx, parentId, commission);
    await exigerNomLibre(tx, { nom, commission, parentId });
    const { id } = await tx.dossierDocument.create({
      data: { nom, commission, parentId, auteurId: profil.id },
    });
    await tracer(tx, profil, "CREE", id, `Espace ${nomEspace(commission)}\u00A0; nom «\u00A0${nom}\u00A0»`);
    return { id };
  });
}

export async function renommerDossier(
  { id, nom }: z.output<typeof schemas.renommageDossierSchema>,
  profil: Profil,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const dossier = await exigerDossier(tx, profil, id);
    exiger(peutModifierDossiers(profil, dossier));
    if (nom === dossier.nom) return { id };
    await exigerNomLibre(tx, { ...dossier, nom }, id);
    await tx.dossierDocument.update({ where: { id }, data: { nom } });
    const details = `Espace ${nomEspace(dossier.commission)}\u00A0; nom «\u00A0${dossier.nom}\u00A0» → «\u00A0${nom}\u00A0»`;
    await tracer(tx, profil, "RENOMME", id, details);
    return { id };
  });
}

export async function deplacerDossier(
  donnees: z.output<typeof schemas.deplacementDossierSchema>,
  profil: Profil,
): Promise<{ id: string }> {
  const { id, espace: commission } = donnees;
  const parentId = donnees.parentId ?? null;
  return db.$transaction(async (tx) => {
    const dossier = await exigerDossier(tx, profil, id);
    exiger(peutDeplacerDossier(profil, dossier, { commission }));

    const tous = await tx.dossierDocument.findMany({
      where: { commission: dossier.commission },
      select: { id: true, parentId: true },
    });
    const branche = new Set([id]);
    // La taille d'un ensemble parcouru augmente pendant l'itération : toute la descendance.
    for (const courant of branche) {
      for (const autre of tous) if (autre.parentId === courant) branche.add(autre.id);
    }
    if (parentId && branche.has(parentId)) {
      throw new ErreurMetier(MESSAGES_DOSSIER.CYCLE, "parentId");
    }
    await exigerParent(tx, parentId, commission);
    if (commission === dossier.commission && parentId === dossier.parentId) return { id };
    await exigerNomLibre(tx, { nom: dossier.nom, commission, parentId }, id);

    const ids = [...branche];
    if (commission !== dossier.commission) {
      // Corbeille comprise : tout le contenu suit le dossier.
      const documents = await tx.document.findMany({
        where: { dossierId: { in: ids } },
        select: { id: true, titre: true, visibilite: true },
      });
      if (commission === null && documents.some((d) => d.visibilite === "COMMISSION")) {
        throw new ErreurMetier(MESSAGES_DOSSIER.VISIBILITE_COMMISSION);
      }
      await tx.dossierDocument.updateMany({ where: { id: { in: ids } }, data: { commission } });
      await tx.document.updateMany({ where: { dossierId: { in: ids } }, data: { commission } });
      for (const document of documents) {
        await consigner(
          tx,
          { ...document, commission },
          "DEPLACEMENT",
          profil.id,
          `Avec son dossier\u00A0: espace ${nomEspace(dossier.commission)} → ${nomEspace(commission)}`,
        );
      }
    }
    await tx.dossierDocument.update({ where: { id }, data: { parentId } });
    await tracer(
      tx,
      profil,
      "DEPLACE",
      id,
      `Espace ${nomEspace(dossier.commission)} → ${nomEspace(commission)}\u00A0; dossier parent ${dossier.parentId ?? "racine"} → ${parentId ?? "racine"}`,
    );
    return { id };
  });
}

/** Un dossier qui ne contient que des documents en corbeille est vide : ils reviennent à la racine. */
export async function supprimerDossier(id: string, profil: Profil): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const dossier = await exigerDossier(tx, profil, id);
    exiger(peutSupprimerDossier(profil, dossier));
    const sousDossiers = await tx.dossierDocument.count({ where: { parentId: id } });
    const documents = await tx.document.count({ where: { dossierId: id, supprimeLe: null } });
    if (sousDossiers + documents > 0) throw new ErreurMetier(MESSAGES_DOSSIER.NON_VIDE);
    await tx.dossierDocument.delete({ where: { id } });
    const details = `Espace ${nomEspace(dossier.commission)}\u00A0; nom «\u00A0${dossier.nom}\u00A0»`;
    await tracer(tx, profil, "SUPPRIME", id, details);
    return { id };
  });
}
