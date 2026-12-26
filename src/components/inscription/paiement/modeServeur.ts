// Réservé aux pages (serveur) : lit l’environnement.
import { connection } from "next/server";

import { choisirPrestataire } from "@/server/paiement/configuration";

import { modePaiement, type ModePaiement } from "./mode";

/** Mode actif, relu à chaque requête et jamais figé à la compilation. */
export async function lireModePaiement(): Promise<ModePaiement> {
  await connection();
  return modePaiement(choisirPrestataire());
}
