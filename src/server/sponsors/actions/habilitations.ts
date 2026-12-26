"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC. L'enveloppe écarte les comptes
// sans accès au module ; le service exige ensuite le rôle ADMINISTRATEUR.
import { avecProfilSponsoring, ecritureSponsoring, type Resultat } from "../action";
import * as habilitations from "../entreprises/habilitations";
import { compteIdSchema } from "../validation/entreprises";

export async function accorderSponsoring(compteId: unknown): Promise<Resultat> {
  return ecritureSponsoring(
    compteIdSchema,
    compteId,
    (id, profil) => habilitations.definirSponsoring(id, true, profil),
    "compteId",
  );
}

export async function retirerSponsoring(compteId: unknown): Promise<Resultat> {
  return ecritureSponsoring(
    compteIdSchema,
    compteId,
    (id, profil) => habilitations.definirSponsoring(id, false, profil),
    "compteId",
  );
}

export async function listerHabilitationsSponsoring(): Promise<
  Resultat<{ comptes: habilitations.CompteSponsoring[] }>
> {
  return avecProfilSponsoring(habilitations.listerHabilitations);
}
