// Recettes saisies à la main : saisie, correction, validation par un autre compte,
// annulation. Chaque écriture relit le profil et la recette dans sa transaction.
import type { z } from "zod";

import type { Prisma } from "@/generated/prisma/client";
import { decalage, paginer, type Page } from "@/server/admin/pagination";
import { db } from "@/server/db";
import { CHAMPS_DROITS_DOCUMENT, peutVoirDocument } from "@/server/documents/droits";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { aujourdhui } from "@/server/projet/dates";
import { exiger } from "@/server/projet/droits";
import { chargerProfil } from "@/server/projet/profil";
import { calculerEmpreinte } from "@/server/sponsors/empreinte";

import {
  CHAMPS_DROITS_RECETTE,
  peutAnnulerRecette,
  peutModifierRecette,
  peutSaisirRecette,
  peutSupprimerRecette,
  peutUtiliserJustificatif,
  peutValiderRecette,
  peutVoirRapports,
  versProfilSponsoring,
  type ProfilSponsoring,
} from "./droits";
import type {
  annulationRecetteSchema,
  filtresRecettesSchema,
  modificationRecetteSchema,
  saisieRecetteSchema,
  StatutRecette,
} from "./validation";

type Tx = Prisma.TransactionClient;

export const RECETTE_INTROUVABLE = "Recette introuvable.";
export const JUSTIFICATIF_INTROUVABLE = "Justificatif introuvable.";
export const CATEGORIE_INDISPONIBLE = "Choisissez une catégorie de recettes en service.";
export const DATE_FUTURE = "Une recette encaissée ne peut pas être datée dans le futur.";
export const REMBOURSEMENT_REFUSE =
  "Seule une dépense payée puis annulée peut faire l’objet d’un remboursement.";
export const REMBOURSEMENT_EXCESSIF =
  "Le total des remboursements dépasserait le montant de la dépense.";
export const RECETTE_VERROUILLEE =
  "Cette recette est validée ou annulée\u00A0: elle ne peut plus être modifiée ni supprimée.";
export const DOUBLE_REGARD_RECETTE =
  "Vous avez saisi ou modifié cette recette\u00A0: un autre compte habilité doit la valider.";
export const ANNULATION_REFUSEE = "Seule une recette validée et non annulée peut être annulée.";
export const RECETTE_MODIFIEE =
  "Cette recette a été modifiée entre-temps\u00A0: rechargez la page et vérifiez-la avant de la valider.";

const ACTION_MODIFICATION = "MODIFICATION_RECETTE";

/** Profil relu dans la transaction : une habilitation retirée prend effet aussitôt. */
export async function relireProfil(tx: Tx, profil: ProfilSponsoring): Promise<ProfilSponsoring> {
  const relu = await chargerProfil(profil.id, tx);
  exiger(relu !== null && relu.actif);
  return versProfilSponsoring(relu);
}

async function relire(tx: Tx, recetteId: string) {
  const recette = await tx.recetteManuelle.findUnique({
    where: { id: recetteId },
    select: {
      ...CHAMPS_DROITS_RECETTE,
      categorieId: true,
      libelle: true,
      montantFcfa: true,
      date: true,
      documentId: true,
      depenseRembourseeId: true,
    },
  });
  if (!recette) throw new ErreurMetier(RECETTE_INTROUVABLE, "recetteId");
  return recette;
}

/** Le justificatif compte par sa dernière version et sa mise à la corbeille. */
const CHAMPS_EMPREINTE_DOCUMENT = {
  supprimeLe: true,
  versions: { select: { numero: true }, orderBy: { numero: "desc" }, take: 1 },
} as const;

function empreinteRecette(r: {
  updatedAt: Date;
  categorieId: string;
  libelle: string;
  montantFcfa: number;
  date: string;
  documentId: string | null;
  depenseRembourseeId: string | null;
  valideeParId: string | null;
  annuleeLe: Date | null;
  document: { supprimeLe: Date | null; versions: { numero: number }[] } | null;
}): string {
  return calculerEmpreinte([
    r.updatedAt,
    r.categorieId,
    r.libelle,
    r.montantFcfa,
    r.date,
    r.documentId,
    r.depenseRembourseeId,
    r.valideeParId,
    r.annuleeLe,
    r.document?.supprimeLe ?? null,
    r.document?.versions[0]?.numero ?? null,
  ]);
}

/** Dans la transaction d'écriture. Sans empreinte fournie, aucun contrôle. */
async function exigerInchangee(tx: Tx, recetteId: string, lue?: string) {
  if (lue === undefined) return;
  const recette = await tx.recetteManuelle.findUniqueOrThrow({
    where: { id: recetteId },
    include: { document: { select: CHAMPS_EMPREINTE_DOCUMENT } },
  });
  if (empreinteRecette(recette) !== lue) throw new ErreurMetier(RECETTE_MODIFIEE);
}

async function verifierCategorie(tx: Tx, categorieId: string) {
  const categorie = await tx.categorieRecette.findUnique({ where: { id: categorieId } });
  if (!categorie?.active) throw new ErreurMetier(CATEGORIE_INDISPONIBLE, "categorieId");
}

function verifierDate(date: string) {
  if (date > aujourdhui()) throw new ErreurMetier(DATE_FUTURE, "date");
}

async function verifierJustificatif(tx: Tx, profil: ProfilSponsoring, documentId: string) {
  const document = await tx.document.findUnique({
    where: { id: documentId },
    select: CHAMPS_DROITS_DOCUMENT,
  });
  if (!document || !peutUtiliserJustificatif(profil, document)) {
    throw new ErreurMetier(JUSTIFICATIF_INTROUVABLE, "documentId");
  }
}

async function verifierRemboursement(
  tx: Tx,
  depenseId: string,
  montantFcfa: number,
  recetteId?: string,
) {
  const depense = await tx.depense.findUnique({
    where: { id: depenseId },
    select: {
      statut: true,
      annuleeLe: true,
      montantFcfa: true,
      remboursements: {
        where: { annuleeLe: null, ...(recetteId && { id: { not: recetteId } }) },
        select: { montantFcfa: true },
      },
    },
  });
  if (!depense || depense.statut !== "PAYEE" || depense.annuleeLe === null) {
    throw new ErreurMetier(REMBOURSEMENT_REFUSE, "depenseRembourseeId");
  }
  const deja = depense.remboursements.reduce((s, r) => s + r.montantFcfa, 0);
  if (deja + montantFcfa > depense.montantFcfa) {
    throw new ErreurMetier(REMBOURSEMENT_EXCESSIF, "montantFcfa");
  }
}

const tracer = (tx: Tx, profil: ProfilSponsoring, action: string, cible: string) =>
  journaliser({ acteur: profil.id, action, cible }, tx);

export async function saisir(
  profil: ProfilSponsoring,
  donnees: z.output<typeof saisieRecetteSchema>,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const acteur = await relireProfil(tx, profil);
    exiger(peutSaisirRecette(acteur));
    await verifierCategorie(tx, donnees.categorieId);
    verifierDate(donnees.date);
    if (donnees.documentId) await verifierJustificatif(tx, acteur, donnees.documentId);
    if (donnees.depenseRembourseeId) {
      await verifierRemboursement(tx, donnees.depenseRembourseeId, donnees.montantFcfa);
    }
    const { id } = await tx.recetteManuelle.create({
      data: { ...donnees, saisieParId: acteur.id },
      select: { id: true },
    });
    await tracer(tx, acteur, "SAISIE_RECETTE", id);
    return { id };
  });
}

export async function modifier(
  profil: ProfilSponsoring,
  { recetteId, ...champs }: z.output<typeof modificationRecetteSchema>,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const acteur = await relireProfil(tx, profil);
    exiger(peutSaisirRecette(acteur));
    const recette = await relire(tx, recetteId);
    exiger(peutModifierRecette(acteur, recette), RECETTE_VERROUILLEE);
    // Sans changement réel : ni écriture, ni trace.
    const change = (Object.keys(champs) as (keyof typeof champs)[]).some(
      (cle) => champs[cle] !== undefined && champs[cle] !== recette[cle],
    );
    if (!change) return { id: recetteId };
    if (champs.categorieId && champs.categorieId !== recette.categorieId) {
      await verifierCategorie(tx, champs.categorieId);
    }
    if (champs.date) verifierDate(champs.date);
    if (champs.documentId && champs.documentId !== recette.documentId) {
      await verifierJustificatif(tx, acteur, champs.documentId);
    }
    const depenseId =
      champs.depenseRembourseeId === undefined
        ? recette.depenseRembourseeId
        : champs.depenseRembourseeId;
    if (depenseId) {
      const montant = champs.montantFcfa ?? recette.montantFcfa;
      await verifierRemboursement(tx, depenseId, montant, recetteId);
    }
    await tx.recetteManuelle.update({
      where: { id: recetteId },
      data: { ...champs, modifieeParId: acteur.id },
    });
    await tracer(tx, acteur, ACTION_MODIFICATION, recetteId);
    return { id: recetteId };
  });
}

export async function supprimer(
  profil: ProfilSponsoring,
  recetteId: string,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const acteur = await relireProfil(tx, profil);
    exiger(peutSaisirRecette(acteur));
    const recette = await relire(tx, recetteId);
    exiger(peutSupprimerRecette(acteur, recette), RECETTE_VERROUILLEE);
    await tx.recetteManuelle.delete({ where: { id: recetteId } });
    await tracer(tx, acteur, "SUPPRESSION_RECETTE", recetteId);
    return { id: recetteId };
  });
}

export async function valider(
  profil: ProfilSponsoring,
  recetteId: string,
  empreinte?: string,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const acteur = await relireProfil(tx, profil);
    exiger(peutSaisirRecette(acteur));
    const recette = await relire(tx, recetteId);
    // Avant l'état : une seconde validation simultanée doit lire « modifiée entre-temps ».
    await exigerInchangee(tx, recetteId, empreinte);
    exiger(recette.valideeParId === null && recette.annuleeLe === null, RECETTE_VERROUILLEE);
    exiger(peutValiderRecette(acteur, recette), DOUBLE_REGARD_RECETTE);
    // `modifieeParId` ne garde que le dernier modificateur : le journal garde les autres.
    const traces = await tx.journalAudit.count({
      where: { acteur: acteur.id, action: ACTION_MODIFICATION, cible: recetteId },
    });
    exiger(traces === 0, DOUBLE_REGARD_RECETTE);
    if (recette.documentId) await verifierJustificatif(tx, acteur, recette.documentId);
    if (recette.depenseRembourseeId) {
      await verifierRemboursement(
        tx,
        recette.depenseRembourseeId,
        recette.montantFcfa,
        recetteId,
      );
    }
    await tx.recetteManuelle.update({
      where: { id: recetteId },
      data: { valideeParId: acteur.id, valideeLe: new Date() },
    });
    await tracer(tx, acteur, "VALIDATION_RECETTE", recetteId);
    return { id: recetteId };
  });
}

export async function annuler(
  profil: ProfilSponsoring,
  { recetteId, motif }: z.output<typeof annulationRecetteSchema>,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const acteur = await relireProfil(tx, profil);
    exiger(acteur.role === "ADMINISTRATEUR");
    const recette = await relire(tx, recetteId);
    exiger(peutAnnulerRecette(acteur, recette), ANNULATION_REFUSEE);
    await tx.recetteManuelle.update({
      where: { id: recetteId },
      data: { annuleeLe: new Date(), annuleeParId: acteur.id, motifAnnulation: motif },
    });
    await tracer(tx, acteur, "ANNULATION_RECETTE", recetteId);
    return { id: recetteId };
  });
}

// --- Liste ---

type Compte = { id: string; nom: string };

export interface VueRecette {
  id: string;
  categorieId: string;
  categorie: string;
  libelle: string;
  montantFcfa: number;
  date: string;
  statut: StatutRecette;
  saisiePar: Compte;
  modifieePar: Compte | null;
  valideePar: Compte | null;
  valideeLe: Date | null;
  annulation: { par: Compte; le: Date; motif: string } | null;
  depenseRemboursee: { id: string; libelle: string } | null;
  aJustificatif: boolean;
  /** `null` si le compte ne voit pas le document. */
  documentId: string | null;
  /** À rendre à `validerRecette` : état lu à l'écran. */
  empreinte?: string;
  droits: { modifier: boolean; supprimer: boolean; valider: boolean; annuler: boolean };
}

const COMPTE = { select: { id: true, nom: true } } as const;

const FILTRES_STATUT: Record<StatutRecette, Prisma.RecetteManuelleWhereInput> = {
  EN_ATTENTE: { valideeParId: null, annuleeLe: null },
  VALIDEE: { valideeParId: { not: null }, annuleeLe: null },
  ANNULEE: { annuleeLe: { not: null } },
};

export async function lister(
  profil: ProfilSponsoring,
  filtres: z.output<typeof filtresRecettesSchema>,
): Promise<Page<VueRecette>> {
  exiger(peutVoirRapports(profil));
  const where: Prisma.RecetteManuelleWhereInput = {
    categorieId: filtres.categorieId,
    ...(filtres.statut && FILTRES_STATUT[filtres.statut]),
  };
  const [total, recettes, modifiees] = await db.$transaction([
    db.recetteManuelle.count({ where }),
    db.recetteManuelle.findMany({
      where,
      include: {
        categorie: { select: { libelle: true } },
        saisiePar: COMPTE,
        modifieePar: COMPTE,
        valideePar: COMPTE,
        annuleePar: COMPTE,
        depenseRemboursee: { select: { id: true, libelle: true } },
        document: { select: { ...CHAMPS_DROITS_DOCUMENT, ...CHAMPS_EMPREINTE_DOCUMENT } },
      },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "asc" }],
      ...decalage(filtres),
    }),
    db.journalAudit.findMany({
      where: { acteur: profil.id, action: ACTION_MODIFICATION },
      select: { cible: true },
    }),
  ]);
  const dejaModifiees = new Set(modifiees.map((t) => t.cible));
  const elements = recettes.map((r): VueRecette => {
    const statut = r.annuleeLe ? "ANNULEE" : r.valideeParId ? "VALIDEE" : "EN_ATTENTE";
    return {
      id: r.id,
      categorieId: r.categorieId,
      categorie: r.categorie.libelle,
      libelle: r.libelle,
      montantFcfa: r.montantFcfa,
      date: r.date,
      statut,
      saisiePar: r.saisiePar,
      modifieePar: r.modifieePar,
      valideePar: r.valideePar,
      valideeLe: r.valideeLe,
      annulation: r.annuleeLe
        ? { par: r.annuleePar!, le: r.annuleeLe, motif: r.motifAnnulation! }
        : null,
      depenseRemboursee: r.depenseRemboursee,
      aJustificatif: r.documentId !== null,
      documentId: r.document && peutVoirDocument(profil, r.document) ? r.documentId : null,
      empreinte: empreinteRecette(r),
      droits: {
        modifier: peutModifierRecette(profil, r),
        supprimer: peutSupprimerRecette(profil, r),
        valider: peutValiderRecette(profil, r) && !dejaModifiees.has(r.id),
        annuler: peutAnnulerRecette(profil, r),
      },
    };
  });
  return paginer(elements, total, filtres);
}
