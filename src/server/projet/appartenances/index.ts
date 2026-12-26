// Appartenances aux commissions et habilitation « trésorerie ». Le profil étant relu à
// chaque appel, un changement prend effet aussitôt.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import type { RoleComite } from "@/server/validation/constantes";

import type { RoleCommission } from "../constantes";
import {
  exiger,
  peutGererAppartenances,
  peutGererTresorerie,
  peutVoirMembresCommission,
} from "../droits";
import type { Profil } from "../profil";
import { COMMISSIONS, nomCommission, type PoleId } from "../referentiel";
import type {
  AjoutAppartenance,
  ChangementRole,
  RetraitAppartenance,
} from "../validation/appartenances";

export const MESSAGES_APPARTENANCE = {
  COMPTE_INTROUVABLE: "Compte introuvable.",
  COMPTE_DESACTIVE: "Ce compte est désactivé.",
  DEJA_MEMBRE: "Ce compte appartient déjà à cette commission.",
  NON_MEMBRE: "Ce compte n’appartient pas à cette commission.",
} as const;

async function compteExistant(tx: Prisma.TransactionClient, id: string) {
  const compte = await tx.compteComite.findUnique({
    where: { id },
    select: { actif: true, tresorerie: true },
  });
  if (!compte) throw new ErreurMetier(MESSAGES_APPARTENANCE.COMPTE_INTROUVABLE, "compteId");
  return compte;
}

async function appartenance(
  tx: Prisma.TransactionClient,
  { compteId, commission }: RetraitAppartenance,
) {
  await compteExistant(tx, compteId);
  return tx.appartenanceCommission.findUnique({
    where: { compteId_commission: { compteId, commission } },
    select: { role: true },
  });
}

export function ajouterAppartenance(
  { compteId, commission, role }: AjoutAppartenance,
  profil: Profil,
): Promise<object> {
  exiger(peutGererAppartenances(profil));
  return db.$transaction(async (tx) => {
    if (!(await compteExistant(tx, compteId)).actif) {
      throw new ErreurMetier(MESSAGES_APPARTENANCE.COMPTE_DESACTIVE, "compteId");
    }
    if (await appartenance(tx, { compteId, commission })) {
      throw new ErreurMetier(MESSAGES_APPARTENANCE.DEJA_MEMBRE, "commission");
    }
    await tx.appartenanceCommission.create({ data: { compteId, commission, role } });
    await journaliser(
      {
        acteur: profil.id,
        action: "APPARTENANCE_AJOUTEE",
        cible: compteId,
        details: `${commission}\u00A0: ${role}`,
      },
      tx,
    );
    return {};
  });
}

export function changerRoleCommission(
  { compteId, commission, role }: ChangementRole,
  profil: Profil,
): Promise<object> {
  exiger(peutGererAppartenances(profil));
  return db.$transaction(async (tx) => {
    const avant = await appartenance(tx, { compteId, commission });
    if (!avant) throw new ErreurMetier(MESSAGES_APPARTENANCE.NON_MEMBRE, "commission");
    if (avant.role === role) return {};
    await tx.appartenanceCommission.update({
      where: { compteId_commission: { compteId, commission } },
      data: { role },
    });
    await journaliser(
      {
        acteur: profil.id,
        action: "APPARTENANCE_MODIFIEE",
        cible: compteId,
        details: `${commission}\u00A0: ${avant.role} → ${role}`,
      },
      tx,
    );
    return {};
  });
}

/** Les activités confiées au compte ne changent pas : il cesse seulement de les voir. */
export function retirerAppartenance(
  { compteId, commission }: RetraitAppartenance,
  profil: Profil,
): Promise<object> {
  exiger(peutGererAppartenances(profil));
  return db.$transaction(async (tx) => {
    const avant = await appartenance(tx, { compteId, commission });
    if (!avant) throw new ErreurMetier(MESSAGES_APPARTENANCE.NON_MEMBRE, "commission");
    await tx.appartenanceCommission.delete({
      where: { compteId_commission: { compteId, commission } },
    });
    await journaliser(
      {
        acteur: profil.id,
        action: "APPARTENANCE_RETIREE",
        cible: compteId,
        details: `${commission}\u00A0: ${avant.role}`,
      },
      tx,
    );
    return {};
  });
}

/** Sans effet, ni trace, si le compte est déjà dans l'état demandé. */
export function definirTresorerie(
  compteId: string,
  tresorerie: boolean,
  profil: Profil,
): Promise<object> {
  exiger(peutGererTresorerie(profil));
  return db.$transaction(async (tx) => {
    const avant = await compteExistant(tx, compteId);
    if (avant.tresorerie === tresorerie) return {};
    if (tresorerie && !avant.actif) {
      throw new ErreurMetier(MESSAGES_APPARTENANCE.COMPTE_DESACTIVE, "compteId");
    }
    await tx.compteComite.update({ where: { id: compteId }, data: { tresorerie } });
    await journaliser(
      {
        acteur: profil.id,
        action: tresorerie ? "TRESORERIE_ACCORDEE" : "TRESORERIE_RETIREE",
        cible: compteId,
      },
      tx,
    );
    return {};
  });
}

// --- Lectures ---

export interface MembreCommission {
  compteId: string;
  nom: string;
  role: RoleCommission;
  /** Renseignés pour l'administrateur seulement. */
  email?: string;
  actif?: boolean;
}

export interface CommissionVue {
  id: string;
  nom: string;
  pole: PoleId;
  /** `null` : le compte ne voit pas les membres de cette commission. */
  membres: MembreCommission[] | null;
}

export async function lireCommissions(
  profil: Profil,
): Promise<{ commissions: CommissionVue[] }> {
  const gestion = peutGererAppartenances(profil);
  const visibles = COMMISSIONS.filter(({ id }) => peutVoirMembresCommission(profil, id));
  const lignes = await db.appartenanceCommission.findMany({
    where: {
      commission: { in: visibles.map(({ id }) => id) },
      ...(!gestion && { compte: { actif: true } }),
    },
    orderBy: [{ role: "asc" }, { compte: { nom: "asc" } }, { compteId: "asc" }],
    select: {
      commission: true,
      compteId: true,
      role: true,
      compte: { select: { nom: true, ...(gestion && { email: true, actif: true }) } },
    },
  });
  return {
    commissions: COMMISSIONS.map(({ id, nom, pole }) => ({
      id,
      nom,
      pole,
      membres: visibles.some((c) => c.id === id)
        ? lignes
            .filter((ligne) => ligne.commission === id)
            .map(({ compteId, role, compte }) => ({ compteId, role, ...compte }))
            // SQLite trie l'enum par ordre alphabétique : les responsables d'abord.
            .sort((a, b) => Number(b.role === "RESPONSABLE") - Number(a.role === "RESPONSABLE"))
        : null,
    })),
  };
}

export interface CompteProjet {
  id: string;
  nom: string;
  email: string;
  role: RoleComite;
  actif: boolean;
  tresorerie: boolean;
  appartenances: { commission: string; role: RoleCommission }[];
}

export async function listerComptesProjet(
  profil: Profil,
): Promise<{ comptes: CompteProjet[] }> {
  exiger(peutGererAppartenances(profil));
  const comptes = await db.compteComite.findMany({
    orderBy: [{ nom: "asc" }, { id: "asc" }],
    select: {
      id: true,
      nom: true,
      email: true,
      role: true,
      actif: true,
      tresorerie: true,
      appartenances: {
        select: { commission: true, role: true },
        orderBy: { commission: "asc" },
      },
    },
  });
  return { comptes };
}

export interface MonProfilProjet {
  id: string;
  nom: string;
  role: RoleComite;
  tresorerie: boolean;
  appartenances: { commission: string; nomCommission: string; role: RoleCommission }[];
}

export async function monProfilProjet(profil: Profil): Promise<{ profil: MonProfilProjet }> {
  const { id, nom, role, tresorerie, appartenances } = profil;
  return {
    profil: {
      id,
      nom,
      role,
      tresorerie,
      appartenances: appartenances.map((a) => ({
        ...a,
        nomCommission: nomCommission(a.commission),
      })),
    },
  };
}
