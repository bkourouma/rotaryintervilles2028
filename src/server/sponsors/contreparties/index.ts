// Contreparties dues à un sponsor.
import type { z } from "zod";

import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { CHAMPS_DROITS_DOCUMENT, peutVoirDocument } from "@/server/documents/droits";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { aujourdhui } from "@/server/projet/dates";
import { exiger, exigerVisible } from "@/server/projet/droits";
import { chargerProfil } from "@/server/projet/profil";

import type { StatutContrepartie } from "../constantes";
import {
  peutEtreCharge,
  peutGererSponsors,
  peutReferencerDocument,
  peutVoirSponsors,
  versProfilSponsoring,
  type ProfilSponsoring,
} from "../droits";
import { entrepriseExistante } from "../engagements/entreprise";
import {
  CHAMPS_PIECE_LUE,
  compterPieces,
  piecesLues,
  type PieceSponsorLue,
} from "../pieces/lecture";
import type {
  ajoutContrepartieSchema,
  ajoutContrepartiesTypesSchema,
  modificationContrepartieSchema,
} from "../validation/contreparties";

import { contrepartiesTypes } from "./types";

export const MESSAGES_CONTREPARTIE = {
  INTROUVABLE: "Contrepartie introuvable.",
  RESPONSABLE: "Ce compte ne peut pas être responsable d’une contrepartie.",
  DOCUMENT_INTROUVABLE: "Document introuvable.",
  AVEC_PREUVE:
    "Cette contrepartie a eu une preuve, même retirée\u00A0: elle ne peut pas être supprimée.",
  TYPE_INCONNU: "Cette contrepartie n’est pas proposée pour le format de l’engagement.",
} as const;

export interface ContrepartieLue {
  id: string;
  libelle: string;
  echeance: string | null;
  statut: StatutContrepartie;
  enRetard: boolean;
  responsable: { id: string; nom: string } | null;
  /** Pièces jointes non retirées. */
  preuves: PieceSponsorLue[];
  /** Un document de la bibliothèque est cité. Il ne vaut pas preuve. */
  referencePresente: boolean;
  /** `null` : aucune référence, ou le compte ne voit pas le document. */
  reference: { id: string; titre: string } | null;
  permissions: {
    /** Fiche et preuves. */
    modifiable: boolean;
    supprimable: boolean;
  };
}

export function contrepartieEnRetard(
  { echeance, statut }: { echeance: string | null; statut: StatutContrepartie },
  jour: string = aujourdhui(),
): boolean {
  return echeance !== null && statut !== "FAITE" && echeance < jour;
}

/** Contreparties de l'entreprise, et les contreparties types pas encore ajoutées. */
export async function lister(entrepriseId: string, profil: ProfilSponsoring) {
  exiger(peutVoirSponsors(profil));
  await entrepriseExistante(db, entrepriseId);
  const lignes = await db.contrepartieSponsor.findMany({
    where: { entrepriseId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: {
      responsable: { select: { id: true, nom: true } },
      document: { select: { id: true, titre: true, ...CHAMPS_DROITS_DOCUMENT } },
      preuves: CHAMPS_PIECE_LUE,
    },
  });
  const modifiable = peutGererSponsors(profil);
  const jour = aujourdhui();
  const contreparties = lignes.map((c): ContrepartieLue => {
    const { document } = c;
    return {
      id: c.id,
      libelle: c.libelle,
      echeance: c.echeance,
      statut: c.statut,
      enRetard: contrepartieEnRetard(c, jour),
      responsable: c.responsable,
      preuves: piecesLues(profil, c.preuves, { contrepartie: c }),
      referencePresente: document !== null && document.supprimeLe === null,
      reference:
        document && peutVoirDocument(profil, document)
          ? { id: document.id, titre: document.titre }
          : null,
      permissions: { modifiable, supprimable: modifiable && c.preuves.length === 0 },
    };
  });
  const engagement = await db.engagementSponsor.findUnique({
    where: { entrepriseId },
    select: { format: true },
  });
  const presentes = new Set(lignes.map(({ libelle }) => libelle));
  const propositions = engagement
    ? contrepartiesTypes(engagement.format).filter((libelle) => !presentes.has(libelle))
    : [];
  return { contreparties, propositions };
}

async function verifierCibles(
  tx: Prisma.TransactionClient,
  profil: ProfilSponsoring,
  { responsableId, documentId }: { responsableId?: string | null; documentId?: string | null },
): Promise<void> {
  if (responsableId) {
    const cible = await chargerProfil(responsableId, tx);
    if (!cible || !peutEtreCharge(versProfilSponsoring(cible))) {
      throw new ErreurMetier(MESSAGES_CONTREPARTIE.RESPONSABLE, "responsableId");
    }
  }
  if (documentId) {
    const document = await tx.document.findUnique({
      where: { id: documentId },
      select: CHAMPS_DROITS_DOCUMENT,
    });
    if (!document || !peutReferencerDocument(profil, document)) {
      throw new ErreurMetier(MESSAGES_CONTREPARTIE.DOCUMENT_INTROUVABLE, "documentId");
    }
  }
}

async function relire(tx: Prisma.TransactionClient, profil: ProfilSponsoring, id: string) {
  return exigerVisible(
    await tx.contrepartieSponsor.findUnique({
      where: { id },
      select: { responsableId: true, documentId: true },
    }),
    () => peutVoirSponsors(profil),
    MESSAGES_CONTREPARTIE.INTROUVABLE,
  );
}

export async function ajouter(
  donnees: z.output<typeof ajoutContrepartieSchema>,
  profil: ProfilSponsoring,
): Promise<{ id: string }> {
  exiger(peutGererSponsors(profil));
  return db.$transaction(async (tx) => {
    await entrepriseExistante(tx, donnees.entrepriseId);
    await verifierCibles(tx, profil, donnees);
    const { id } = await tx.contrepartieSponsor.create({ data: donnees, select: { id: true } });
    await journaliser(
      { acteur: profil.id, action: "SPONSOR_CONTREPARTIE_AJOUTEE", cible: id },
      tx,
    );
    return { id };
  });
}

export async function ajouterTypes(
  { entrepriseId, libelles }: z.output<typeof ajoutContrepartiesTypesSchema>,
  profil: ProfilSponsoring,
): Promise<{ ajoutees: number }> {
  exiger(peutGererSponsors(profil));
  return db.$transaction(async (tx) => {
    await entrepriseExistante(tx, entrepriseId);
    const engagement = await tx.engagementSponsor.findUnique({
      where: { entrepriseId },
      select: { format: true },
    });
    const proposees = engagement ? contrepartiesTypes(engagement.format) : [];
    if (!libelles.every((libelle) => proposees.includes(libelle))) {
      throw new ErreurMetier(MESSAGES_CONTREPARTIE.TYPE_INCONNU, "libelles");
    }
    const presentes = new Set(
      (
        await tx.contrepartieSponsor.findMany({
          where: { entrepriseId },
          select: { libelle: true },
        })
      ).map(({ libelle }) => libelle),
    );
    let ajoutees = 0;
    // Une par une : l'ordre de création est celui de l'affichage.
    for (const libelle of new Set(libelles)) {
      if (presentes.has(libelle)) continue;
      const { id } = await tx.contrepartieSponsor.create({
        data: { entrepriseId, libelle },
        select: { id: true },
      });
      await journaliser(
        { acteur: profil.id, action: "SPONSOR_CONTREPARTIE_AJOUTEE", cible: id },
        tx,
      );
      ajoutees += 1;
    }
    return { ajoutees };
  });
}

export async function modifier(
  { id, ...champs }: z.output<typeof modificationContrepartieSchema>,
  profil: ProfilSponsoring,
): Promise<{ id: string }> {
  exiger(peutGererSponsors(profil));
  return db.$transaction(async (tx) => {
    const avant = await relire(tx, profil, id);
    // Seul ce qui change est revérifié : un ancien responsable ne bloque pas la fiche.
    await verifierCibles(tx, profil, {
      responsableId: champs.responsableId !== avant.responsableId ? champs.responsableId : null,
      documentId: champs.documentId !== avant.documentId ? champs.documentId : null,
    });
    await tx.contrepartieSponsor.update({ where: { id }, data: champs });
    await journaliser(
      { acteur: profil.id, action: "SPONSOR_CONTREPARTIE_MODIFIEE", cible: id },
      tx,
    );
    return { id };
  });
}

export async function supprimer(id: string, profil: ProfilSponsoring): Promise<{ id: string }> {
  exiger(peutGererSponsors(profil));
  return db.$transaction(async (tx) => {
    await relire(tx, profil, id);
    if ((await compterPieces(tx, { type: "contrepartie", id }, { retirees: true })) > 0) {
      throw new ErreurMetier(MESSAGES_CONTREPARTIE.AVEC_PREUVE);
    }
    await tx.contrepartieSponsor.delete({ where: { id } });
    await journaliser(
      { acteur: profil.id, action: "SPONSOR_CONTREPARTIE_SUPPRIMEE", cible: id },
      tx,
    );
    return { id };
  });
}
