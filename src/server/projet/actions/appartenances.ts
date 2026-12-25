"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer par
// `ecritureProjet`, `lectureProjet` ou `avecProfil`.
import { avecProfil, ecritureProjet, type Resultat } from "../action";
import * as appartenances from "../appartenances";
import * as schemas from "../validation/appartenances";

export async function ajouterAppartenance(entree: unknown): Promise<Resultat> {
  return ecritureProjet(
    schemas.ajoutAppartenanceSchema,
    entree,
    appartenances.ajouterAppartenance,
  );
}

export async function changerRoleCommission(entree: unknown): Promise<Resultat> {
  return ecritureProjet(
    schemas.changementRoleSchema,
    entree,
    appartenances.changerRoleCommission,
  );
}

export async function retirerAppartenance(entree: unknown): Promise<Resultat> {
  return ecritureProjet(
    schemas.retraitAppartenanceSchema,
    entree,
    appartenances.retirerAppartenance,
  );
}

export async function accorderTresorerie(compteId: unknown): Promise<Resultat> {
  return ecritureProjet(
    schemas.compteIdSchema,
    compteId,
    (id, profil) => appartenances.definirTresorerie(id, true, profil),
    "compteId",
  );
}

export async function retirerTresorerie(compteId: unknown): Promise<Resultat> {
  return ecritureProjet(
    schemas.compteIdSchema,
    compteId,
    (id, profil) => appartenances.definirTresorerie(id, false, profil),
    "compteId",
  );
}

export async function lireCommissions(): Promise<
  Resultat<{ commissions: appartenances.CommissionVue[] }>
> {
  return avecProfil(appartenances.lireCommissions);
}

export async function listerComptesProjet(): Promise<
  Resultat<{ comptes: appartenances.CompteProjet[] }>
> {
  return avecProfil(appartenances.listerComptesProjet);
}

export async function lireMonProfilProjet(): Promise<
  Resultat<{ profil: appartenances.MonProfilProjet }>
> {
  return avecProfil(appartenances.monProfilProjet);
}
