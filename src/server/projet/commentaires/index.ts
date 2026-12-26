// Commentaires d'une activité et mentions. La suppression est réversible : un
// commentaire supprimé n'est plus jamais lu ni renvoyé.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";

import { activiteVisible } from "../activites/commun";
import {
  CHAMPS_DROITS_COMMENTAIRE,
  exiger,
  exigerVisible,
  peutCommenter,
  peutEtreMentionne,
  peutModifierCommentaire,
  peutSupprimerCommentaire,
  peutVoirCommentaire,
} from "../droits";
import { notifier } from "../notifier";
import { listerProfils, type Profil } from "../profil";
import type { AjoutCommentaire, ModificationCommentaire } from "../validation/commentaires";

export const MESSAGES_COMMENTAIRE = {
  INTROUVABLE: "Commentaire introuvable.",
  MENTION_IMPOSSIBLE: "Ce compte ne peut pas être mentionné sur cette activité.",
} as const;

export interface CommentaireVue {
  id: string;
  texte: string;
  auteur: { id: string; nom: string };
  mentions: { id: string; nom: string }[];
  createdAt: Date;
  modifieLe: Date | null;
  peutModifier: boolean;
  peutSupprimer: boolean;
}

export interface CompteMentionnable {
  id: string;
  nom: string;
}

async function verifierMentions(
  tx: Prisma.TransactionClient,
  activite: { commission: string },
  ids: string[],
): Promise<void> {
  if (ids.length === 0) return;
  const profils = await listerProfils({ ids, client: tx });
  const admis = profils.filter((cible) => peutEtreMentionne(cible, activite));
  if (admis.length !== ids.length) {
    throw new ErreurMetier(MESSAGES_COMMENTAIRE.MENTION_IMPOSSIBLE, "mentionIds");
  }
}

async function commentaireVisible(tx: Prisma.TransactionClient, profil: Profil, id: string) {
  const trouve = await tx.commentaireActivite.findUnique({
    where: { id },
    select: {
      ...CHAMPS_DROITS_COMMENTAIRE,
      activiteId: true,
      texte: true,
      activite: { select: { id: true, titre: true, commission: true } },
      mentions: { select: { compteId: true } },
    },
  });
  return exigerVisible(
    trouve,
    (c) => peutVoirCommentaire(profil, c),
    MESSAGES_COMMENTAIRE.INTROUVABLE,
  );
}

export function ajouterCommentaire(
  { activiteId, texte, mentionIds }: AjoutCommentaire,
  profil: Profil,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const activite = await activiteVisible(tx, profil, activiteId);
    exiger(peutCommenter(profil, activite));
    await verifierMentions(tx, activite, mentionIds);
    const { id } = await tx.commentaireActivite.create({
      data: {
        activiteId,
        auteurId: profil.id,
        texte,
        mentions: { create: mentionIds.map((compteId) => ({ compteId })) },
      },
      select: { id: true },
    });
    await journaliser({ acteur: profil.id, action: "COMMENTAIRE_AJOUTE", cible: id }, tx);
    await notifier(
      {
        type: "MENTION",
        commentaire: { id },
        activite: { id: activiteId, titre: activite.titre },
        auteurNom: profil.nom,
      },
      { destinataires: mentionIds, acteurId: profil.id },
      tx,
    );
    return { id };
  });
}

export function modifierCommentaire(
  { id, texte, mentionIds }: ModificationCommentaire,
  profil: Profil,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const avant = await commentaireVisible(tx, profil, id);
    exiger(peutModifierCommentaire(profil, avant));

    const anciens = new Set(avant.mentions.map(({ compteId }) => compteId));
    const nouveaux = new Set(mentionIds ?? anciens);
    const ajoutes = [...nouveaux].filter((compteId) => !anciens.has(compteId));
    const retires = [...anciens].filter((compteId) => !nouveaux.has(compteId));
    if (texte === avant.texte && ajoutes.length === 0 && retires.length === 0) return { id };
    await verifierMentions(tx, avant.activite, ajoutes);

    await tx.commentaireActivite.update({
      where: { id },
      data: {
        texte,
        modifieLe: new Date(),
        mentions: {
          deleteMany: { compteId: { in: retires } },
          create: ajoutes.map((compteId) => ({ compteId })),
        },
      },
    });
    await journaliser({ acteur: profil.id, action: "COMMENTAIRE_MODIFIE", cible: id }, tx);
    await notifier(
      {
        type: "MENTION",
        commentaire: { id },
        activite: avant.activite,
        auteurNom: profil.nom,
      },
      { destinataires: ajoutes, acteurId: profil.id },
      tx,
    );
    return { id };
  });
}

export function supprimerCommentaire(id: string, profil: Profil): Promise<object> {
  return db.$transaction(async (tx) => {
    const commentaire = await commentaireVisible(tx, profil, id);
    exiger(peutSupprimerCommentaire(profil, commentaire));
    await tx.commentaireActivite.update({
      where: { id },
      data: { supprimeLe: new Date(), supprimeParId: profil.id },
    });
    await journaliser({ acteur: profil.id, action: "COMMENTAIRE_SUPPRIME", cible: id }, tx);
    return {};
  });
}

/** Du plus ancien au plus récent, commentaires supprimés exclus. */
export async function lireCommentaires(
  activiteId: string,
  profil: Profil,
): Promise<{ commentaires: CommentaireVue[]; peutCommenter: boolean }> {
  const activite = await db.$transaction((tx) => activiteVisible(tx, profil, activiteId));
  const lignes = await db.commentaireActivite.findMany({
    where: { activiteId, supprimeLe: null },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      texte: true,
      createdAt: true,
      modifieLe: true,
      auteurId: true,
      supprimeLe: true,
      auteur: { select: { id: true, nom: true } },
      mentions: {
        select: { compte: { select: { id: true, nom: true } } },
        orderBy: { compteId: "asc" },
      },
    },
  });
  return {
    peutCommenter: peutCommenter(profil, activite),
    commentaires: lignes
      .map((ligne) => ({ ...ligne, activite }))
      .filter((ligne) => peutVoirCommentaire(profil, ligne))
      .map((ligne) => ({
        id: ligne.id,
        texte: ligne.texte,
        auteur: ligne.auteur,
        mentions: ligne.mentions.map(({ compte }) => compte),
        createdAt: ligne.createdAt,
        modifieLe: ligne.modifieLe,
        peutModifier: peutModifierCommentaire(profil, ligne),
        peutSupprimer: peutSupprimerCommentaire(profil, ligne),
      })),
  };
}

/** Comptes que le formulaire peut proposer en mention : identifiant et nom seulement. */
export async function comptesMentionnables(
  activiteId: string,
  profil: Profil,
): Promise<{ comptes: CompteMentionnable[] }> {
  const activite = await db.$transaction((tx) => activiteVisible(tx, profil, activiteId));
  exiger(peutCommenter(profil, activite));
  const profils = await listerProfils();
  return {
    comptes: profils
      .filter((cible) => peutEtreMentionne(cible, activite))
      .map(({ id, nom }) => ({ id, nom })),
  };
}
