// Dépenses : saisie, modification, validation, paiement. Chaque opération relit la
// dépense dans sa transaction, pour qu'une validation ne croise pas une modification.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import type { z } from "zod";

import {
  CHAMPS_DROITS_DEPENSE,
  etatApprobation,
  exiger,
  exigerVisible,
  peutAnnulerDepense,
  peutModifierDepense,
  peutPayerDepense,
  peutSaisirDepense,
  peutSupprimerDepense,
  peutValiderDepense,
  peutVoirDepense,
  type Profil,
} from "../droits";
import type {
  annulationDepenseSchema,
  modificationDepenseSchema,
  saisieDepenseSchema,
} from "../validation/budget";
import { annulerApprobations, lireSeuil, notifierApprobateurs } from "./approbations";
import { DEPENSE_INTROUVABLE } from "./lectures";
import { LIGNE_INTROUVABLE } from "./lignes";
import { ACTION_DEPENSE_MODIFIEE, depensesModifieesPar } from "./modifications";

type Tx = Prisma.TransactionClient;

const ANNULEE = "Cette dépense est annulée\u00A0: elle ne peut plus être modifiée, approuvée ni payée.";
const ANNULEE_CONSERVEE = "Une dépense annulée est conservée\u00A0: elle ne se supprime pas.";
const DEJA_VALIDEE = "Cette dépense est validée\u00A0: elle ne peut plus être modifiée ni supprimée.";
const DOUBLE_REGARD =
  "Vous avez saisi ou modifié cette dépense\u00A0: un autre compte habilité doit la valider.";
const DEJA_APPROUVEE =
  "Vous avez déjà approuvé cette dépense\u00A0: un autre compte doit donner la seconde approbation.";
const SECONDE_PAR_ADMINISTRATEUR =
  "La seconde approbation de cette dépense revient à un administrateur.";
const AVEC_HISTORIQUE =
  "Cette dépense a des approbations enregistrées\u00A0: elle ne peut pas être supprimée.";

async function relire(tx: Tx, profil: Profil, depenseId: string) {
  return exigerVisible(
    await tx.depense.findUnique({
      where: { id: depenseId },
      select: {
        ...CHAMPS_DROITS_DEPENSE,
        ligneId: true,
        libelle: true,
        date: true,
        beneficiaire: true,
        _count: { select: { piecesJointes: true } },
      },
    }),
    (depense) => peutVoirDepense(profil, depense),
    DEPENSE_INTROUVABLE,
  );
}

async function ligneDeDestination(tx: Tx, ligneId: string) {
  const ligne = await tx.ligneBudget.findUnique({
    where: { id: ligneId },
    select: { commission: true },
  });
  if (!ligne) throw new ErreurMetier(LIGNE_INTROUVABLE, "ligneId");
  return ligne;
}

function tracer(tx: Tx, profil: Profil, action: string, cible: string, commission: string) {
  return journaliser(
    { acteur: profil.id, action, cible, details: `commission\u00A0: ${commission}` },
    tx,
  );
}

export async function saisir(
  profil: Profil,
  donnees: z.output<typeof saisieDepenseSchema>,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const { commission } = await ligneDeDestination(tx, donnees.ligneId);
    exiger(peutSaisirDepense(profil, commission));
    const depense = await tx.depense.create({
      data: { ...donnees, saisieParId: profil.id },
      select: { id: true },
    });
    await tracer(tx, profil, "DEPENSE_SAISIE", depense.id, commission);
    await notifierApprobateurs(tx, depense.id, profil.id);
    return { id: depense.id };
  });
}

export async function modifier(
  profil: Profil,
  { depenseId, ...champs }: z.output<typeof modificationDepenseSchema>,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const depense = await relire(tx, profil, depenseId);
    let refus = depense.valideeParId ? DEJA_VALIDEE : undefined;
    if (depense.annuleeLe) refus = ANNULEE;
    exiger(peutModifierDepense(profil, depense), refus);
    // Sans changement réel : ni écriture, ni trace, ni approbation annulée.
    const change = (Object.keys(champs) as (keyof typeof champs)[]).some(
      (cle) => champs[cle] !== undefined && champs[cle] !== depense[cle],
    );
    if (!change) return { id: depenseId };
    let { commission } = depense.ligne;
    if (champs.ligneId !== undefined && champs.ligneId !== depense.ligneId) {
      ({ commission } = await ligneDeDestination(tx, champs.ligneId));
      exiger(peutSaisirDepense(profil, commission));
    }
    await tx.depense.update({
      where: { id: depenseId },
      data: { ...champs, modifieeParId: profil.id },
    });
    await tracer(tx, profil, ACTION_DEPENSE_MODIFIEE, depenseId, commission);
    await annulerApprobations(tx, depenseId, profil.id, commission);
    return { id: depenseId };
  });
}

export async function supprimer(profil: Profil, depenseId: string): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const depense = await relire(tx, profil, depenseId);
    let motif: string | undefined;
    if (depense.approbations.length > 0 && peutModifierDepense(profil, depense)) {
      motif = AVEC_HISTORIQUE;
    }
    if (depense.valideeParId) motif = DEJA_VALIDEE;
    if (depense.annuleeLe) {
      // « Conservée » n'est dit qu'à qui aurait eu le droit de la supprimer.
      const avant = { ...depense, annuleeLe: null, valideeParId: null };
      motif = peutModifierDepense(profil, { ...avant, statut: "ENGAGEE" })
        ? ANNULEE_CONSERVEE
        : undefined;
    }
    exiger(peutSupprimerDepense(profil, depense), motif);
    // La base refuse de supprimer une dépense à laquelle une pièce reste rattachée.
    if (depense._count.piecesJointes > 0) {
      throw new ErreurMetier(
        "Cette dépense a des justificatifs enregistrés\u00A0: elle ne peut pas être supprimée.",
      );
    }
    await tx.depense.delete({ where: { id: depenseId } });
    await tracer(tx, profil, "DEPENSE_SUPPRIMEE", depenseId, depense.ligne.commission);
    return { id: depenseId };
  });
}

/** Donne une approbation ; `validee` dit si c'était la dernière exigée. */
export async function valider(
  profil: Profil,
  depenseId: string,
): Promise<{ id: string; validee: boolean }> {
  return db.$transaction(async (tx) => {
    const depense = await relire(tx, profil, depenseId);
    if (depense.annuleeLe) throw new ErreurMetier(ANNULEE);
    if (depense.valideeParId) throw new ErreurMetier("Cette dépense est déjà validée.");
    const aSaisiOuModifie =
      depense.saisieParId === profil.id ||
      depense.modifieeParId === profil.id ||
      (await depensesModifieesPar(profil.id, [depenseId], tx)).size > 0;
    const seuil = await lireSeuil(tx);
    const { requises, administrateurRequis } = etatApprobation(depense, seuil);
    const enCours = depense.approbations.filter(({ annuleeLe }) => annuleeLe === null);
    let motif: string | undefined;
    if (administrateurRequis) motif = SECONDE_PAR_ADMINISTRATEUR;
    if (enCours.some(({ approbateurId }) => approbateurId === profil.id)) motif = DEJA_APPROUVEE;
    if (aSaisiOuModifie) motif = DOUBLE_REGARD;
    exiger(peutValiderDepense(profil, depense, seuil) && !aSaisiOuModifie, motif);

    const approbation = await tx.approbationDepense.create({
      data: { depenseId, approbateurId: profil.id },
      select: { id: true, createdAt: true },
    });
    const validee = enCours.length + 1 >= requises;
    const { commission } = depense.ligne;
    if (validee) {
      await tx.depense.update({
        where: { id: depenseId },
        data: { valideeParId: profil.id, valideeLe: approbation.createdAt },
      });
      await tracer(tx, profil, "DEPENSE_VALIDEE", depenseId, commission);
    } else {
      await tracer(tx, profil, "DEPENSE_APPROUVEE", depenseId, commission);
      await notifierApprobateurs(tx, depenseId, profil.id, approbation.id);
    }
    return { id: depenseId, validee };
  });
}

export async function payer(profil: Profil, depenseId: string): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const depense = await relire(tx, profil, depenseId);
    if (depense.annuleeLe) throw new ErreurMetier(ANNULEE);
    if (depense.statut === "PAYEE") throw new ErreurMetier("Cette dépense est déjà payée.");
    exiger(
      peutPayerDepense(profil, depense),
      depense.valideeParId
        ? undefined
        : "Cette dépense doit être validée avant d’être marquée payée.",
    );
    await tx.depense.update({
      where: { id: depenseId },
      data: { statut: "PAYEE", payeeParId: profil.id, payeeLe: new Date() },
    });
    await tracer(tx, profil, "DEPENSE_PAYEE", depenseId, depense.ligne.commission);
    return { id: depenseId };
  });
}

/**
 * Définitif : la dépense reste en base avec son historique, ses justificatifs et son
 * statut, mais ne compte plus. Les demandes d'approbation non lues sont closes.
 */
export async function annuler(
  profil: Profil,
  { depenseId, motif }: z.output<typeof annulationDepenseSchema>,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const depense = await relire(tx, profil, depenseId);
    exiger(
      peutAnnulerDepense(profil, depense),
      depense.annuleeLe ? "Cette dépense est déjà annulée." : undefined,
    );
    const annuleeLe = new Date();
    await tx.depense.update({
      where: { id: depenseId },
      data: { annuleeLe, annuleeParId: profil.id, motifAnnulation: motif },
    });
    await tx.notification.updateMany({
      where: { depenseId, type: "DEPENSE_A_VALIDER", lueLe: null },
      data: { lueLe: annuleeLe },
    });
    // Ni montant ni motif au journal.
    await tracer(tx, profil, "DEPENSE_ANNULEE", depenseId, depense.ligne.commission);
    return { id: depenseId };
  });
}
