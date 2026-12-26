"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer par
// l'enveloppe de `../action`, qui vérifie la session avant toute lecture ou écriture.
// Les droits sont vérifiés dans les services de `../budget`.
import type { Page } from "@/server/admin/pagination";

import { avecProfil, ecritureProjet, lectureProjet, type Resultat } from "../action";
import { consulterSeuil, reglerSeuil } from "../budget/approbations";
import * as depenses from "../budget/depenses";
import { importer, type BilanImport } from "../budget/import";
import * as lectures from "../budget/lectures";
import * as lignes from "../budget/lignes";
import {
  annulationDepenseSchema,
  creationLigneBudgetSchema,
  filtresDepensesSchema,
  importBudgetSchema,
  modificationDepenseSchema,
  modificationLigneBudgetSchema,
  saisieDepenseSchema,
  seuilApprobationSchema,
} from "../validation/budget";
import { commissionSchema, identifiantSchema } from "../validation/commun";

export async function syntheseBudget(): Promise<Resultat<lectures.SyntheseBudget>> {
  return avecProfil(lectures.syntheseBudget);
}

export async function budgetCommission(
  commission: unknown,
): Promise<Resultat<lectures.BudgetCommission>> {
  return lectureProjet(
    commissionSchema,
    commission,
    (id, profil) => lectures.budgetCommission(profil, id),
    "commission",
  );
}

export async function listerDepenses(
  filtres?: unknown,
): Promise<Resultat<Page<lectures.VueDepense>>> {
  return lectureProjet(filtresDepensesSchema, filtres ?? {}, (lus, profil) =>
    lectures.listerDepenses(profil, lus),
  );
}

/** Dépenses que le compte connecté peut approuver (`droits.valider` de `listerDepenses`). */
export async function compterDepensesAApprouver(): Promise<Resultat<{ nombre: number }>> {
  return avecProfil(async (profil) => ({
    nombre: await lectures.compterDepensesAApprouver(profil),
  }));
}

export async function detailDepense(
  depenseId: unknown,
): Promise<Resultat<lectures.VueDepense>> {
  return lectureProjet(
    identifiantSchema,
    depenseId,
    (id, profil) => lectures.detailDepense(profil, id),
    "depenseId",
  );
}

export async function creerLigneBudget(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(creationLigneBudgetSchema, entree, (donnees, profil) =>
    lignes.creerLigne(profil, donnees),
  );
}

export async function modifierLigneBudget(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(modificationLigneBudgetSchema, entree, (donnees, profil) =>
    lignes.modifierLigne(profil, donnees),
  );
}

export async function supprimerLigneBudget(ligneId: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(
    identifiantSchema,
    ligneId,
    (id, profil) => lignes.supprimerLigne(profil, id),
    "ligneId",
  );
}

export async function saisirDepense(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(saisieDepenseSchema, entree, (donnees, profil) =>
    depenses.saisir(profil, donnees),
  );
}

export async function modifierDepense(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(modificationDepenseSchema, entree, (donnees, profil) =>
    depenses.modifier(profil, donnees),
  );
}

export async function supprimerDepense(depenseId: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(
    identifiantSchema,
    depenseId,
    (id, profil) => depenses.supprimer(profil, id),
    "depenseId",
  );
}

/** Approuve la dépense ; `validee: false` : une seconde approbation est attendue. */
export async function validerDepense(
  depenseId: unknown,
): Promise<Resultat<{ id: string; validee: boolean }>> {
  return ecritureProjet(
    identifiantSchema,
    depenseId,
    (id, profil) => depenses.valider(profil, id),
    "depenseId",
  );
}

export async function lireSeuilApprobation(): Promise<
  Resultat<{ seuilFcfa: number | null; droits: { regler: boolean } }>
> {
  return avecProfil(consulterSeuil);
}

export async function reglerSeuilApprobation(
  entree: unknown,
): Promise<Resultat<{ seuilFcfa: number | null }>> {
  return ecritureProjet(seuilApprobationSchema, entree, ({ seuilFcfa }, profil) =>
    reglerSeuil(profil, seuilFcfa),
  );
}

export async function marquerDepensePayee(
  depenseId: unknown,
): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(
    identifiantSchema,
    depenseId,
    (id, profil) => depenses.payer(profil, id),
    "depenseId",
  );
}

/** Administrateur seul, définitif, motif obligatoire. */
export async function annulerDepense(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(annulationDepenseSchema, entree, (donnees, profil) =>
    depenses.annuler(profil, donnees),
  );
}

export async function importerBudget(entree: unknown): Promise<Resultat<BilanImport>> {
  const resultat = await ecritureProjet(
    importBudgetSchema,
    entree,
    async ({ contenu }, profil) => ({ rapport: await importer(profil, contenu) }),
  );
  if (!resultat.ok) return resultat;
  const { rapport } = resultat;
  return "erreurs" in rapport
    ? { ok: false, erreurs: rapport.erreurs }
    : { ok: true, ...rapport.bilan };
}
