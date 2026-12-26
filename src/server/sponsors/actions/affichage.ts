"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer par
// l'enveloppe de `../action`, qui vérifie la session et l'habilitation avant tout.
// L'envoi d'un logo passe par `POST /api/sponsors/entreprises/[id]/logo`.
import { avecProfilSponsoring, ecritureSponsoring, type Resultat } from "../action";
import * as logos from "../logo";
import * as affichage from "../public/affichage";
import type { GroupeSponsors } from "../public/groupes";
import {
  identifiantSchema,
  masquageSchema,
  ordreAffichageSchema,
} from "../validation/affichage";

export async function lireAffichagePublic(): Promise<
  Resultat<{
    groupes: GroupeSponsors<affichage.SponsorAffichage>[];
    droits?: { ordonner: boolean };
  }>
> {
  return avecProfilSponsoring(affichage.lireAffichage);
}

export async function changerMasquageSponsor(entree: unknown): Promise<Resultat> {
  return ecritureSponsoring(masquageSchema, entree, (donnees, profil) =>
    affichage.changerMasquage(profil, donnees),
  );
}

/** Réservé aux administrateurs : règle `peutOrdonnerSponsors`. */
export async function ordonnerSponsors(entree: unknown): Promise<Resultat> {
  return ecritureSponsoring(ordreAffichageSchema, entree, (donnees, profil) =>
    affichage.ordonner(profil, donnees),
  );
}

export async function retirerLogoSponsor(entrepriseId: unknown): Promise<Resultat> {
  return ecritureSponsoring(
    identifiantSchema,
    entrepriseId,
    (id, profil) => logos.retirerLogo(profil, id),
    "entrepriseId",
  );
}
