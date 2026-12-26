// Lectures communes à la fiche et à ses pages de modification. À appeler après
// `exigerAccesSponsoring()` : un compte non habilité ne lit rien.
import { randomUUID } from "node:crypto";

import { notFound } from "next/navigation";

import { exigerResultat } from "@/components/admin/garde";
import { lireEntreprise } from "@/server/sponsors/actions/entreprises";
import { MESSAGES_ENTREPRISE } from "@/server/sponsors/entreprises/commun";
import type { FicheEntreprise } from "@/server/sponsors/entreprises/lectures";

import { estIdentifiant } from "./logique";

/** L’entreprise ; page introuvable si elle n’existe pas. */
export async function lireFiche(id: string): Promise<FicheEntreprise> {
  if (!estIdentifiant(id)) notFound();
  const resultat = await lireEntreprise(id);
  if (
    !resultat.ok &&
    Object.values(resultat.erreurs).flat().includes(MESSAGES_ENTREPRISE.INTROUVABLE)
  ) {
    notFound();
  }
  return exigerResultat(resultat).entreprise;
}

/**
 * Adresse du logo réservée aux habilités. L’adresse change à chaque rendu : sinon, le
 * navigateur garderait l’image d’avant un remplacement.
 */
export function adresseLogo({ id, aUnLogo }: Pick<FicheEntreprise, "id" | "aUnLogo">) {
  return aUnLogo ? `/api/sponsors/entreprises/${id}/logo?v=${randomUUID()}` : null;
}
