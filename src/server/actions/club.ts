"use server";

// Chaque export est un point d'entrée public : l'entrée est toujours validée.
import { enregistrerClub, type ClubCree } from "@/server/inscriptions/creation";
import { limiter } from "@/server/debit";
import { executerAction } from "@/server/inscriptions/executer";
import type { Resultat } from "@/server/types";
import { inscriptionClubSchema } from "@/server/validation/club";

export async function creerInscriptionClub(
  entree: unknown,
): Promise<Resultat<ClubCree>> {
  return executerAction(
    "creerInscriptionClub",
    inscriptionClubSchema,
    entree,
    limiter("club", enregistrerClub),
  );
}
