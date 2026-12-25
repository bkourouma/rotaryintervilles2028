"use server";

// Chaque export est un point d'entrée PUBLIC. Rien ici ne doit permettre de
// marquer une inscription payée, sauf la simulation, impossible en production.
import { z } from "zod";

import { limiter } from "@/server/debit";
import { executerAction } from "@/server/inscriptions/executer";
import {
  confirmerSimulation,
  declarer,
  demarrer,
  lirePaiementSimule,
  type PaiementDemarre,
  type PaiementSimule,
  refuserSimulation,
} from "@/server/paiement/parcours";
import type { Resultat } from "@/server/types";
import {
  declarerPaiementSchema,
  demarrerPaiementSchema,
} from "@/server/validation/paiement";

const refSimulationSchema = z
  .string({ error: "Ce paiement simulé est introuvable." })
  .regex(/^[0-9A-F]{32}$/, { error: "Ce paiement simulé est introuvable." });

export async function demarrerPaiement(entree: unknown): Promise<Resultat<PaiementDemarre>> {
  return executerAction(
    "demarrerPaiement",
    demarrerPaiementSchema,
    entree,
    limiter("demarragePaiement", demarrer),
  );
}

export async function declarerPaiement(
  entree: unknown,
): Promise<
  Resultat<{ reference: string; montantFcfa: number; statut: "PAIEMENT_A_VERIFIER" }>
> {
  return executerAction(
    "declarerPaiement",
    declarerPaiementSchema,
    entree,
    limiter("declarationPaiement", declarer),
  );
}

export async function obtenirPaiementSimule(ref: unknown): Promise<Resultat<PaiementSimule>> {
  return executerAction("obtenirPaiementSimule", refSimulationSchema, ref, lirePaiementSimule);
}

export async function confirmerPaiementSimule(
  ref: unknown,
): Promise<Resultat<PaiementSimule>> {
  return executerAction(
    "confirmerPaiementSimule",
    refSimulationSchema,
    ref,
    confirmerSimulation,
  );
}

export async function refuserPaiementSimule(ref: unknown): Promise<Resultat<PaiementSimule>> {
  return executerAction("refuserPaiementSimule", refSimulationSchema, ref, refuserSimulation);
}
