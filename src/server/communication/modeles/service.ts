// Modèles de message : droits, écriture et journal d'audit.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { exiger } from "@/server/projet/droits";

import type { CanalMessage, CategorieMessage } from "../constantes";
import { peutGererModeles, peutUtiliserModeles, type Profil } from "../droits";
import type { DonneesModele } from "../validation/modeles";
import { MODELES_FOURNIS } from "./fournis";

export const MESSAGES_MODELE = {
  INTROUVABLE: "Modèle introuvable.",
  FOURNI: "Un modèle fourni ne se supprime pas\u00A0: modifiez-le.",
} as const;

export interface Modele {
  id: string;
  nom: string;
  canal: CanalMessage;
  categorie: CategorieMessage;
  objet: string | null;
  corps: string;
  modeleMetaNom: string | null;
  modeleMetaLangue: string | null;
  /** Modèle fourni, modifiable mais non supprimable. */
  fourni: boolean;
  majLe: Date;
}

function presenter(m: Prisma.ModeleMessageGetPayload<object>): Modele {
  return {
    id: m.id,
    nom: m.nom,
    canal: m.canal,
    categorie: m.categorie,
    objet: m.objet,
    corps: m.corps,
    modeleMetaNom: m.modeleMetaNom,
    modeleMetaLangue: m.modeleMetaLangue,
    fourni: m.origine !== null,
    majLe: m.updatedAt,
  };
}

/** Crée les modèles fournis qui manquent ; un modèle existant n'est jamais réécrit. */
function creerFournis(profil: Profil): Promise<number> {
  return db.$transaction(async (tx) => {
    const presents = await tx.modeleMessage.findMany({
      where: { origine: { not: null } },
      select: { origine: true },
    });
    const origines = new Set(presents.map((m) => m.origine));
    const manquants = MODELES_FOURNIS.filter((m) => !origines.has(m.origine));
    for (const data of manquants) await tx.modeleMessage.create({ data });
    if (manquants.length) {
      await journaliser(
        {
          acteur: profil.id,
          action: "MODELES_INITIALISES",
          cible: "modeles",
          details: `${manquants.length} modèle(s) fourni(s) créé(s)`,
        },
        tx,
      );
    }
    return manquants.length;
  });
}

export async function initialiser(profil: Profil): Promise<{ crees: number }> {
  exiger(peutGererModeles(profil));
  return { crees: await creerFournis(profil) };
}

/** La première lecture installe les modèles fournis. */
export async function lister(profil: Profil): Promise<{ modeles: Modele[] }> {
  exiger(peutUtiliserModeles(profil));
  if ((await db.modeleMessage.count({ where: { origine: { not: null } } })) === 0) {
    await creerFournis(profil);
  }
  const modeles = await db.modeleMessage.findMany({
    orderBy: [{ nom: "asc" }, { canal: "asc" }, { id: "asc" }],
  });
  return { modeles: modeles.map(presenter) };
}

export async function lire(id: string, profil: Profil): Promise<{ modele: Modele }> {
  exiger(peutUtiliserModeles(profil));
  const modele = await db.modeleMessage.findUnique({ where: { id } });
  if (!modele) throw new ErreurMetier(MESSAGES_MODELE.INTROUVABLE, "id");
  return { modele: presenter(modele) };
}

export function creer(donnees: DonneesModele, profil: Profil): Promise<{ id: string }> {
  exiger(peutGererModeles(profil));
  return db.$transaction(async (tx) => {
    const { id } = await tx.modeleMessage.create({
      data: { ...donnees, auteurId: profil.id },
      select: { id: true },
    });
    await journaliser({ acteur: profil.id, action: "MODELE_CREE", cible: id }, tx);
    return { id };
  });
}

export function modifier(
  { id, ...donnees }: DonneesModele & { id: string },
  profil: Profil,
): Promise<object> {
  exiger(peutGererModeles(profil));
  return db.$transaction(async (tx) => {
    const { count } = await tx.modeleMessage.updateMany({ where: { id }, data: donnees });
    if (!count) throw new ErreurMetier(MESSAGES_MODELE.INTROUVABLE, "id");
    await journaliser({ acteur: profil.id, action: "MODELE_MODIFIE", cible: id }, tx);
    return {};
  });
}

export function supprimer(id: string, profil: Profil): Promise<object> {
  exiger(peutGererModeles(profil));
  return db.$transaction(async (tx) => {
    const modele = await tx.modeleMessage.findUnique({
      where: { id },
      select: { origine: true },
    });
    if (!modele) throw new ErreurMetier(MESSAGES_MODELE.INTROUVABLE, "id");
    if (modele.origine !== null) throw new ErreurMetier(MESSAGES_MODELE.FOURNI, "id");
    await tx.modeleMessage.delete({ where: { id } });
    await journaliser({ acteur: profil.id, action: "MODELE_SUPPRIME", cible: id }, tx);
    return {};
  });
}
