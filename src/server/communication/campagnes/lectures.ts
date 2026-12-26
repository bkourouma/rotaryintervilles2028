// Lectures : liste, détail et lignes d'envoi. Les aperçus sont dans `../audiences`.
import type { Campagne, Prisma } from "@/generated/prisma/client";
import { decalage, paginer, type Page } from "@/server/admin/pagination";
import { db } from "@/server/db";
import { exiger, exigerVisible } from "@/server/projet/droits";

import type {
  CanalMessage,
  CategorieMessage,
  ModeWhatsApp,
  MotifEcart,
  StatutCampagne,
  StatutDestinataire,
  StatutLivraison,
  TypeCible,
} from "../constantes";
import {
  filtreCampagnesVisibles,
  peutExporterCampagne,
  peutGererCampagne,
  peutVoirCampagne,
  peutVoirDestinataires,
  type Profil,
} from "../droits";
import { ISSUE_INCONNUE } from "../file";
import { cibleAudienceSchema, type CibleAudience } from "../validation/audiences";
import type { ListeCampagnes, ListeDestinataires } from "../validation/campagnes";
import { MESSAGES_CAMPAGNE } from "./messages";

export interface Auteur {
  id: string;
  nom: string;
}

export interface ResumeCampagne {
  id: string;
  nom: string;
  canal: CanalMessage;
  modeWhatsApp: ModeWhatsApp | null;
  categorie: CategorieMessage;
  typeCible: TypeCible;
  commission: string | null;
  statut: StatutCampagne;
  planifieeLe: Date | null;
  lanceeLe: Date | null;
  termineeLe: Date | null;
  annuleeLe: Date | null;
  createdAt: Date;
  auteur: Auteur;
  parStatut: Partial<Record<StatutDestinataire, number>>;
}

async function auteurs(ids: string[]): Promise<Map<string, Auteur>> {
  const comptes = await db.compteComite.findMany({
    where: { id: { in: ids } },
    select: { id: true, nom: true },
  });
  return new Map(comptes.map((compte) => [compte.id, compte]));
}

async function nombresParStatut(ids: string[]) {
  const groupes = await db.destinataireCampagne.groupBy({
    by: ["campagneId", "statut"],
    where: { campagneId: { in: ids } },
    _count: { _all: true },
  });
  const nombres = new Map<string, ResumeCampagne["parStatut"]>(ids.map((id) => [id, {}]));
  for (const { campagneId, statut, _count } of groupes) {
    nombres.get(campagneId)![statut] = _count._all;
  }
  return nombres;
}

function resumer(c: Campagne, auteur: Auteur | undefined, parStatut: ResumeCampagne["parStatut"]) {
  return {
    id: c.id,
    nom: c.nom,
    canal: c.canal,
    modeWhatsApp: c.modeWhatsApp,
    categorie: c.categorie,
    typeCible: c.typeCible,
    commission: c.commission,
    statut: c.statut,
    planifieeLe: c.planifieeLe,
    lanceeLe: c.lanceeLe,
    termineeLe: c.termineeLe,
    annuleeLe: c.annuleeLe,
    createdAt: c.createdAt,
    auteur: auteur ?? { id: c.auteurId, nom: "" },
    parStatut,
  } satisfies ResumeCampagne;
}

export async function lister(
  { page, parPage, statut, canal, typeCible }: ListeCampagnes,
  profil: Profil,
): Promise<Page<ResumeCampagne>> {
  const where: Prisma.CampagneWhereInput = {
    AND: [filtreCampagnesVisibles(profil), { statut, canal, typeCible }],
  };
  const [campagnes, total] = await db.$transaction([
    db.campagne.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      ...decalage({ page, parPage }),
    }),
    db.campagne.count({ where }),
  ]);
  const comptes = await auteurs(campagnes.map((c) => c.auteurId));
  const nombres = await nombresParStatut(campagnes.map((c) => c.id));
  return paginer(
    campagnes.map((c) => resumer(c, comptes.get(c.auteurId), nombres.get(c.id)!)),
    total,
    { page, parPage },
  );
}

export interface DetailCampagne extends ResumeCampagne {
  objet: string | null;
  corps: string;
  modeleMetaNom: string | null;
  modeleMetaLangue: string | null;
  cible: CibleAudience;
  annuleePar: Auteur | null;
  motifAnnulation: string | null;
  statistiques: {
    total: number;
    parMotif: Partial<Record<MotifEcart, number>>;
    parLivraison: Partial<Record<StatutLivraison, number>>;
    /** Messages peut-être partis, en échec ou annulés. */
    issuesInconnues: number;
  };
  droits: { gerer: boolean; voirDestinataires: boolean; exporter: boolean };
}

export async function detail(id: string, profil: Profil): Promise<{ campagne: DetailCampagne }> {
  const c = exigerVisible(
    await db.campagne.findUnique({ where: { id } }),
    (campagne) => peutVoirCampagne(profil, campagne),
    MESSAGES_CAMPAGNE.INTROUVABLE,
  );
  const comptes = await auteurs([c.auteurId, c.annuleeParId ?? ""]);
  const parStatut = (await nombresParStatut([id])).get(id)!;
  const motifs = await db.destinataireCampagne.groupBy({
    by: ["motifEcart"],
    where: { campagneId: id, motifEcart: { not: null } },
    _count: { _all: true },
  });
  const livraisons = await db.destinataireCampagne.groupBy({
    by: ["statutLivraison"],
    where: { campagneId: id, statutLivraison: { not: null } },
    _count: { _all: true },
  });
  // Une campagne annulée pendant un envoi garde aussi, en ANNULE, des issues inconnues.
  const issuesInconnues = await db.destinataireCampagne.count({
    where: {
      campagneId: id,
      statut: { in: ["ECHEC", "ANNULE"] },
      erreur: { startsWith: ISSUE_INCONNUE },
    },
  });
  return {
    campagne: {
      ...resumer(c, comptes.get(c.auteurId), parStatut),
      objet: c.objet,
      corps: c.corps,
      modeleMetaNom: c.modeleMetaNom,
      modeleMetaLangue: c.modeleMetaLangue,
      cible: cibleAudienceSchema.parse(c.filtres),
      annuleePar: (c.annuleeParId && comptes.get(c.annuleeParId)) || null,
      motifAnnulation: c.motifAnnulation,
      statistiques: {
        total: Object.values(parStatut).reduce((somme, n) => somme + n, 0),
        parMotif: Object.fromEntries(motifs.map((g) => [g.motifEcart!, g._count._all])),
        parLivraison: Object.fromEntries(
          livraisons.map((g) => [g.statutLivraison!, g._count._all]),
        ),
        issuesInconnues,
      },
      droits: {
        gerer: peutGererCampagne(profil, c),
        voirDestinataires: peutVoirDestinataires(profil, c),
        exporter: peutExporterCampagne(profil, c),
      },
    },
  };
}

const CHAMPS_LIGNE = {
  id: true,
  nomAffiche: true,
  email: true,
  telephone: true,
  statut: true,
  motifEcart: true,
  tentatives: true,
  prochaineTentativeLe: true,
  erreur: true,
  envoyeLe: true,
  statutLivraison: true,
  livraisonLe: true,
} satisfies Prisma.DestinataireCampagneSelect;

export type LigneDestinataire = Prisma.DestinataireCampagneGetPayload<{
  select: typeof CHAMPS_LIGNE;
}>;

export async function destinataires(
  { campagneId, statut, motifEcart, page, parPage }: ListeDestinataires,
  profil: Profil,
): Promise<Page<LigneDestinataire>> {
  const campagne = exigerVisible(
    await db.campagne.findUnique({ where: { id: campagneId } }),
    (c) => peutVoirCampagne(profil, c),
    MESSAGES_CAMPAGNE.INTROUVABLE,
  );
  exiger(peutVoirDestinataires(profil, campagne));
  const where = { campagneId, statut, motifEcart };
  const [lignes, total] = await db.$transaction([
    db.destinataireCampagne.findMany({
      where,
      orderBy: [{ nomAffiche: "asc" }, { id: "asc" }],
      ...decalage({ page, parPage }),
      select: CHAMPS_LIGNE,
    }),
    db.destinataireCampagne.count({ where }),
  ]);
  return paginer(lignes, total, { page, parPage });
}
