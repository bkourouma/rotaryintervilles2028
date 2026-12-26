"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer par
// `ecritureProjet`, `lectureProjet` ou `avecProfil`.
import { avecProfil, ecritureProjet, type Resultat } from "@/server/projet/action";

import * as habilitations from "../habilitations";
import { compteIdSchema } from "../validation/habilitations";

export async function accorderCommunication(compteId: unknown): Promise<Resultat> {
  return ecritureProjet(
    compteIdSchema,
    compteId,
    (id, profil) => habilitations.definirCommunication(id, true, profil),
    "compteId",
  );
}

export async function retirerCommunication(compteId: unknown): Promise<Resultat> {
  return ecritureProjet(
    compteIdSchema,
    compteId,
    (id, profil) => habilitations.definirCommunication(id, false, profil),
    "compteId",
  );
}

export async function listerHabilitesCommunication(): Promise<
  Resultat<{ comptes: habilitations.CompteHabilite[] }>
> {
  return avecProfil(habilitations.listerHabilites);
}
