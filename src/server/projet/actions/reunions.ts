"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer par
// `ecritureProjet` ou `lectureProjet`.
import { ecritureProjet, lectureProjet, type Resultat } from "../action";
import { convertirAction } from "../reunions/conversion";
import * as gestion from "../reunions/gestion";
import * as lectures from "../reunions/lectures";
import * as schemas from "../validation/reunions";

export async function creerCompteRendu(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(schemas.creationCompteRenduSchema, entree, gestion.creerCompteRendu);
}

export async function modifierCompteRendu(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(
    schemas.modificationCompteRenduSchema,
    entree,
    gestion.modifierCompteRendu,
  );
}

export async function validerCompteRendu(
  compteRenduId: unknown,
): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(
    schemas.compteRenduIdSchema,
    compteRenduId,
    gestion.validerCompteRendu,
    "compteRenduId",
  );
}

export async function rouvrirCompteRendu(
  compteRenduId: unknown,
): Promise<Resultat<{ id: string }>> {
  return ecritureProjet(
    schemas.compteRenduIdSchema,
    compteRenduId,
    gestion.rouvrirCompteRendu,
    "compteRenduId",
  );
}

export async function supprimerCompteRendu(compteRenduId: unknown): Promise<Resultat> {
  return ecritureProjet(
    schemas.compteRenduIdSchema,
    compteRenduId,
    gestion.supprimerCompteRendu,
    "compteRenduId",
  );
}

export async function convertirActionEnActivite(
  entree: unknown,
): Promise<Resultat<{ activiteId: string }>> {
  return ecritureProjet(schemas.conversionActionSchema, entree, convertirAction);
}

export async function listerComptesRendus(
  filtres: unknown = {},
): Promise<Resultat<lectures.ListeComptesRendus>> {
  return lectureProjet(
    schemas.filtresComptesRendusSchema,
    filtres,
    lectures.listerComptesRendus,
  );
}

export async function lireCompteRendu(
  compteRenduId: unknown,
): Promise<Resultat<{ compteRendu: lectures.CompteRenduVue }>> {
  return lectureProjet(
    schemas.compteRenduIdSchema,
    compteRenduId,
    lectures.lireCompteRendu,
    "compteRenduId",
  );
}

export async function listerComptesPresentables(
  entree: unknown = {},
): Promise<Resultat<{ comptes: { id: string; nom: string }[] }>> {
  return lectureProjet(
    schemas.comptesPresentablesSchema,
    entree,
    lectures.listerComptesPresentables,
  );
}
