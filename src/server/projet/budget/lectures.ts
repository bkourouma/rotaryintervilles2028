// Lectures du budget. Aucune fonction ne renvoie un montant d'une commission que le
// profil ne voit pas.
import type { Prisma } from "@/generated/prisma/client";
import { decalage, paginer, type Page } from "@/server/admin/pagination";
import { db } from "@/server/db";
import type { z } from "zod";

import type { StatutDepense } from "../constantes";
import {
  commissionsBudgetVisibles,
  etatApprobation,
  exiger,
  exigerVisible,
  peutAnnulerDepense,
  peutGererLigneBudget,
  peutModifierDepense,
  peutPayerDepense,
  peutSaisirDepense,
  peutSupprimerDepense,
  peutValiderDepense,
  peutVoirBudgetCommission,
  peutVoirBudgetGlobal,
  peutVoirDepense,
  CHAMPS_DROITS_DEPENSE,
  type DepenseDroits,
  type Profil,
} from "../droits";
import { COMMISSIONS, nomCommission, type CommissionId, type PoleId } from "../referentiel";
import type { filtresDepensesSchema } from "../validation/budget";
import { lireSeuil } from "./approbations";
import { depensesModifieesPar } from "./modifications";
import { additionner, synthetiserLigne, type Synthese } from "./synthese";

export const DEPENSE_INTROUVABLE = "Dépense introuvable.";

export interface LigneSynthese extends Synthese {
  id: string;
  libelle: string;
}

export interface BudgetCommission extends Synthese {
  commission: CommissionId;
  nom: string;
  pole: PoleId;
  lignes: LigneSynthese[];
  /** Droits du compte, pour afficher ou masquer les boutons. */
  droits: { gererLignes: boolean; saisirDepense: boolean };
}

export interface SyntheseBudget {
  commissions: BudgetCommission[];
  /** `null` si le compte n'a pas accès à la synthèse globale. */
  global: Synthese | null;
}

/** Budget des commissions demandées, dans l'ordre du référentiel. */
export async function budgetDesCommissions(
  profil: Profil,
  demandees: readonly string[],
): Promise<BudgetCommission[]> {
  const visibles = demandees.filter((c) => peutVoirBudgetCommission(profil, c));
  const lignes = await db.ligneBudget.findMany({
    where: { commission: { in: visibles } },
    select: {
      id: true,
      commission: true,
      libelle: true,
      montantPrevuFcfa: true,
      depenses: {
        select: { montantFcfa: true, statut: true, valideeParId: true, annuleeLe: true },
      },
    },
  });
  lignes.sort((a, b) => a.libelle.localeCompare(b.libelle, "fr"));
  return COMMISSIONS.filter(({ id }) => visibles.includes(id)).map(({ id, nom, pole }) => {
    const siennes = lignes
      .filter((ligne) => ligne.commission === id)
      .map((ligne) => ({
        id: ligne.id,
        libelle: ligne.libelle,
        ...synthetiserLigne(ligne.montantPrevuFcfa, ligne.depenses),
      }));
    return {
      commission: id,
      nom,
      pole,
      ...additionner(siennes),
      lignes: siennes,
      droits: {
        gererLignes: peutGererLigneBudget(profil, id),
        saisirDepense: peutSaisirDepense(profil, id),
      },
    };
  });
}

export async function syntheseBudget(profil: Profil): Promise<SyntheseBudget> {
  const visibles = commissionsBudgetVisibles(profil);
  exiger(visibles.length > 0);
  const commissions = await budgetDesCommissions(profil, visibles);
  return {
    commissions,
    global: peutVoirBudgetGlobal(profil) ? additionner(commissions) : null,
  };
}

export async function budgetCommission(
  profil: Profil,
  commission: CommissionId,
): Promise<BudgetCommission> {
  exiger(peutVoirBudgetCommission(profil, commission));
  const [budget] = await budgetDesCommissions(profil, [commission]);
  return budget;
}

// --- Dépenses ---

const COMPTE = { select: { id: true, nom: true } } as const;

const CHAMPS_DEPENSE = {
  id: true,
  ligneId: true,
  ligne: { select: { commission: true, libelle: true } },
  libelle: true,
  montantFcfa: true,
  date: true,
  beneficiaire: true,
  statut: true,
  saisieParId: true,
  saisiePar: COMPTE,
  modifieeParId: true,
  modifieePar: COMPTE,
  valideeParId: true,
  valideePar: COMPTE,
  valideeLe: true,
  approbations: {
    select: {
      approbateurId: true,
      approbateur: COMPTE,
      createdAt: true,
      annuleeLe: true,
      annuleePar: COMPTE,
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  },
  payeePar: COMPTE,
  payeeLe: true,
  annuleeLe: true,
  annuleePar: COMPTE,
  motifAnnulation: true,
  createdAt: true,
} satisfies Prisma.DepenseSelect;

type LigneDepense = Prisma.DepenseGetPayload<{ select: typeof CHAMPS_DEPENSE }>;
type Compte = { id: string; nom: string };

export interface VueApprobation {
  approbateur: Compte;
  le: Date;
  /** Renseignés quand la dépense a changé avant sa validation. */
  annuleeLe: Date | null;
  annuleePar: Compte | null;
}

export interface VueDepense {
  id: string;
  ligneId: string;
  ligneLibelle: string;
  commission: string;
  commissionNom: string;
  libelle: string;
  montantFcfa: number;
  date: string;
  beneficiaire: string | null;
  statut: StatutDepense;
  saisiePar: Compte;
  modifieePar: Compte | null;
  valideePar: Compte | null;
  valideeLe: Date | null;
  /** Historique complet, de la plus ancienne à la plus récente. */
  approbations: VueApprobation[];
  approbationsRequises: number;
  approbationsManquantes: number;
  /** La prochaine approbation revient à un administrateur. */
  administrateurRequis: boolean;
  payeePar: Compte | null;
  payeeLe: Date | null;
  /** Renseignée : la dépense ne compte plus dans aucun total. */
  annulation: { par: Compte; le: Date; motif: string } | null;
  createdAt: Date;
  droits: {
    modifier: boolean;
    supprimer: boolean;
    valider: boolean;
    payer: boolean;
    annuler: boolean;
  };
}

/** Les comptes sont déjà décrits par `saisiePar`, `modifieePar` et `valideePar`. */
function sansIdentifiants<T extends object>(champs: T) {
  const copie: Partial<Record<string, unknown>> = { ...champs };
  delete copie.saisieParId;
  delete copie.modifieeParId;
  delete copie.valideeParId;
  return copie as Omit<T, "saisieParId" | "modifieeParId" | "valideeParId">;
}

/** Dépenses qui attendent leur validation : filtre `enAttente` et décompte. */
const EN_ATTENTE = { valideeParId: null, annuleeLe: null } satisfies Prisma.DepenseWhereInput;

/** La règle de `droits.valider` : `modifiees` vient de `depensesModifieesPar`. */
function peutApprouver(
  profil: Profil,
  depense: DepenseDroits & { id: string },
  seuil: number | null,
  modifiees: ReadonlySet<string>,
): boolean {
  return peutValiderDepense(profil, depense, seuil) && !modifiees.has(depense.id);
}

async function presenter(profil: Profil, depenses: LigneDepense[]): Promise<VueDepense[]> {
  const modifiees = await depensesModifieesPar(
    profil.id,
    depenses.map(({ id }) => id),
  );
  const seuil = await lireSeuil();
  return depenses.map((depense) => {
    const { ligne, approbations, annuleeLe, annuleePar, motifAnnulation, ...champs } = depense;
    const etat = etatApprobation(depense, seuil);
    return {
      ...sansIdentifiants(champs),
      annulation: annuleeLe
        ? { par: annuleePar!, le: annuleeLe, motif: motifAnnulation! }
        : null,
      approbations: approbations.map(({ approbateur, createdAt, annuleeLe, annuleePar }) => ({
        approbateur,
        le: createdAt,
        annuleeLe,
        annuleePar,
      })),
      approbationsRequises: etat.requises,
      approbationsManquantes: etat.manquantes,
      administrateurRequis: etat.administrateurRequis,
      ligneLibelle: ligne.libelle,
      commission: ligne.commission,
      commissionNom: nomCommission(ligne.commission),
      droits: {
        modifier: peutModifierDepense(profil, depense),
        supprimer: peutSupprimerDepense(profil, depense),
        valider: peutApprouver(profil, depense, seuil, modifiees),
        payer: peutPayerDepense(profil, depense),
        annuler: peutAnnulerDepense(profil, depense),
      },
    };
  });
}

export async function listerDepenses(
  profil: Profil,
  filtres: z.output<typeof filtresDepensesSchema>,
): Promise<Page<VueDepense>> {
  const visibles = commissionsBudgetVisibles(profil);
  exiger(visibles.length > 0);
  const { commission, ligneId, statut, enAttente } = filtres;
  if (commission) exiger(peutVoirBudgetCommission(profil, commission));
  const where: Prisma.DepenseWhereInput = {
    ligne: { commission: commission ?? { in: visibles } },
    ligneId,
    statut,
    ...(enAttente && EN_ATTENTE),
  };
  const [total, depenses] = await db.$transaction([
    db.depense.count({ where }),
    db.depense.findMany({
      where,
      select: CHAMPS_DEPENSE,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "asc" }],
      ...decalage(filtres),
    }),
  ]);
  return paginer(await presenter(profil, depenses), total, filtres);
}

/**
 * Nombre de dépenses dont `droits.valider` est vrai pour ce compte, sans charger la liste :
 * seulement les champs que les règles utilisent, et seulement les dépenses en attente.
 */
export async function compterDepensesAApprouver(profil: Profil): Promise<number> {
  const visibles = commissionsBudgetVisibles(profil);
  exiger(visibles.length > 0);
  const enAttente = await db.depense.findMany({
    where: { ligne: { commission: { in: visibles } }, ...EN_ATTENTE },
    select: { id: true, ...CHAMPS_DROITS_DEPENSE },
  });
  if (enAttente.length === 0) return 0;
  const modifiees = await depensesModifieesPar(
    profil.id,
    enAttente.map(({ id }) => id),
  );
  const seuil = await lireSeuil();
  return enAttente.filter((depense) => peutApprouver(profil, depense, seuil, modifiees)).length;
}

export async function detailDepense(profil: Profil, depenseId: string): Promise<VueDepense> {
  const depense = exigerVisible(
    await db.depense.findUnique({ where: { id: depenseId }, select: CHAMPS_DEPENSE }),
    (trouvee) => peutVoirDepense(profil, trouvee),
    DEPENSE_INTROUVABLE,
  );
  const [vue] = await presenter(profil, [depense]);
  return vue;
}
