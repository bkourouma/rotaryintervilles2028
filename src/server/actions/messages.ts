"use server";

// Chaque export est un point d'entrée public : l'entrée est toujours validée.
import { limiter } from "@/server/debit";
import { executerAction } from "@/server/inscriptions/executer";
import {
  enregistrerContact,
  enregistrerPartenariat,
  estRobot,
} from "@/server/messages";
import type { Resultat } from "@/server/types";
import { contactSchema, partenariatSchema } from "@/server/validation/messages";

export async function envoyerMessageContact(entree: unknown): Promise<Resultat> {
  // Réponse identique au succès, sans rien enregistrer.
  if (estRobot(entree)) return { ok: true };
  return executerAction(
    "envoyerMessageContact",
    contactSchema,
    entree,
    limiter("contact", enregistrerContact),
  );
}

export async function envoyerDemandePartenariat(entree: unknown): Promise<Resultat> {
  if (estRobot(entree)) return { ok: true };
  return executerAction(
    "envoyerDemandePartenariat",
    partenariatSchema,
    entree,
    limiter("partenariat", enregistrerPartenariat),
  );
}
