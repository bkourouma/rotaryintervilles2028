// Liste et détail des comptes rendus. Rien ne sort sans le filtre de visibilité.
import type { Prisma } from "@/generated/prisma/client";
import { decalage, paginer, type Page } from "@/server/admin/pagination";
import { db } from "@/server/db";

import type { StatutActivite, StatutCompteRendu } from "../constantes";
import {
  exiger,
  filtreComptesRendusVisibles,
  peutConvertirAction,
  peutCreerCompteRendu,
  peutModifierCompteRendu,
  peutRouvrirCompteRendu,
  peutSupprimerCompteRendu,
  peutValiderCompteRendu,
  peutVoirActivite,
} from "../droits";
import { listerProfils, type Profil } from "../profil";
import { IDS_COMMISSION, type CommissionId } from "../referentiel";
import type { FiltresComptesRendus } from "../validation/reunions";

import { compteRenduVisible } from "./commun";

export interface CompteRenduResume {
  id: string;
  titre: string;
  date: string;
  /** `null` : plénière. */
  commission: string | null;
  statut: StatutCompteRendu;
  nombreDecisions: number;
  nombreActions: number;
}

export interface ListeComptesRendus {
  comptesRendus: Page<CompteRenduResume>;
  /** Où le compte peut créer un compte rendu. */
  commissionsCreables: CommissionId[];
  peutCreerPleniere: boolean;
}

export async function listerComptesRendus(
  filtres: FiltresComptesRendus,
  profil: Profil,
): Promise<ListeComptesRendus> {
  const { commission, pleniere, statut, du, au } = filtres;
  const where: Prisma.CompteRenduWhereInput = {
    AND: [
      filtreComptesRendusVisibles(profil),
      { commission: pleniere ? null : commission, statut, date: { gte: du, lte: au } },
    ],
  };
  const total = await db.compteRendu.count({ where });
  const lignes = await db.compteRendu.findMany({
    where,
    orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "asc" }],
    ...decalage(filtres),
    select: {
      id: true,
      titre: true,
      date: true,
      commission: true,
      statut: true,
      _count: { select: { decisions: true, actions: true } },
    },
  });
  const elements = lignes.map(({ _count, ...ligne }) => ({
    ...ligne,
    nombreDecisions: _count.decisions,
    nombreActions: _count.actions,
  }));
  return {
    comptesRendus: paginer(elements, total, filtres),
    commissionsCreables: IDS_COMMISSION.filter((c) =>
      peutCreerCompteRendu(profil, { commission: c }),
    ),
    peutCreerPleniere: peutCreerCompteRendu(profil, { commission: null }),
  };
}

interface Personne {
  id: string;
  nom: string;
}

export interface ActionVue {
  id: string;
  libelle: string;
  commission: string | null;
  responsable: Personne | null;
  echeance: string | null;
  convertie: boolean;
  /** `null` si non convertie, ou si le compte ne voit pas l'activité. */
  activite: { id: string; titre: string; statut: StatutActivite; avancement: number } | null;
  peutConvertir: boolean;
}

export interface CompteRenduVue {
  id: string;
  titre: string;
  date: string;
  commission: string | null;
  statut: StatutCompteRendu;
  lieu: string | null;
  lienVisio: string | null;
  ordreDuJour: string | null;
  auteur: Personne;
  valideLe: Date | null;
  validePar: Personne | null;
  presents: { comptes: Personne[]; invites: string[] };
  decisions: { id: string; texte: string }[];
  actions: ActionVue[];
  droits: {
    modifier: boolean;
    valider: boolean;
    rouvrir: boolean;
    supprimer: boolean;
  };
}

const PERSONNE = { select: { id: true, nom: true } } as const;

export async function lireCompteRendu(
  id: string,
  profil: Profil,
): Promise<{ compteRendu: CompteRenduVue }> {
  await compteRenduVisible(db, profil, id);
  const lu = await db.compteRendu.findUniqueOrThrow({
    where: { id },
    select: {
      id: true,
      titre: true,
      date: true,
      commission: true,
      statut: true,
      lieu: true,
      lienVisio: true,
      ordreDuJour: true,
      auteur: PERSONNE,
      valideLe: true,
      validePar: PERSONNE,
      presents: { select: { nomInvite: true, compte: PERSONNE }, orderBy: { id: "asc" } },
      decisions: { select: { id: true, texte: true }, orderBy: { ordre: "asc" } },
      actions: {
        orderBy: { ordre: "asc" },
        select: {
          id: true,
          libelle: true,
          commission: true,
          responsable: PERSONNE,
          echeance: true,
          activite: {
            select: {
              id: true,
              titre: true,
              statut: true,
              avancement: true,
              commission: true,
            },
          },
        },
      },
    },
  });
  const { presents, actions, ...champs } = lu;

  return {
    compteRendu: {
      ...champs,
      presents: {
        comptes: presents
          .flatMap(({ compte }) => (compte ? [compte] : []))
          .sort((a, b) => a.nom.localeCompare(b.nom, "fr")),
        invites: presents.flatMap(({ nomInvite }) => (nomInvite ? [nomInvite] : [])),
      },
      actions: actions.map(({ activite, ...action }) => {
        const cible = action.commission ?? lu.commission;
        const commissions = cible ? [cible] : IDS_COMMISSION;
        let visible: ActionVue["activite"] = null;
        if (activite && peutVoirActivite(profil, activite)) {
          const { id, titre, statut, avancement } = activite;
          visible = { id, titre, statut, avancement };
        }
        return {
          ...action,
          convertie: activite !== null,
          activite: visible,
          peutConvertir:
            activite === null &&
            commissions.some((c) => peutConvertirAction(profil, lu, c)),
        };
      }),
      droits: {
        modifier: peutModifierCompteRendu(profil, lu),
        valider: peutValiderCompteRendu(profil, lu),
        rouvrir: peutRouvrirCompteRendu(profil, lu),
        supprimer: peutSupprimerCompteRendu(profil, lu),
      },
    },
  };
}

/** Noms des comptes actifs, pour choisir présents et responsables d'action. */
export async function listerComptesPresentables(
  { commission }: { commission?: CommissionId },
  profil: Profil,
): Promise<{ comptes: Personne[] }> {
  exiger(peutCreerCompteRendu(profil, { commission: commission ?? null }));
  const profils = await listerProfils();
  return { comptes: profils.map(({ id, nom }) => ({ id, nom })) };
}
