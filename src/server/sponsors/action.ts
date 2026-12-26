// Enveloppe des actions et lectures du module : session, habilitation, validation, erreurs.
// Même usage que `src/server/projet/action.ts` :
//
//   "use server";
//   export async function creerEntreprise(entree: unknown): Promise<Resultat<{ id: string }>> {
//     return ecritureSponsoring(creationEntrepriseSchema, entree, (donnees, profil) =>
//       entreprises.creer(donnees, profil),
//     );
//   }
//
// Un compte qui n'est ni administrateur ni habilité « sponsoring » est refusé AVANT la
// validation, sans que le service soit appelé. Le service vérifie quand même ses droits,
// avec un profil et un objet relus en base. `avecToutProfil` est la seule exception.
import type { z } from "zod";

import { commeMembre, lire, rafraichir } from "@/server/auth/action";
import { exiger } from "@/server/projet/droits";
import { exigerProfil, profilConnecte } from "@/server/projet/profil";
import type { Resultat } from "@/server/types";

import { peutVoirSponsors, versProfilSponsoring, type ProfilSponsoring } from "./droits";

export { ErreurMetier } from "@/server/inscriptions/executer";
export { AccesRefuseError } from "@/server/erreurs";
export type { Resultat } from "@/server/types";
export type { ProfilSponsoring } from "./droits";

/** Profil de la session en cours, habilité ou non, ou `null`. Pour les pages et les routes. */
export async function profilSponsoringConnecte(): Promise<ProfilSponsoring | null> {
  const profil = await profilConnecte();
  return profil && versProfilSponsoring(profil);
}

async function exigerHabilite(): Promise<ProfilSponsoring> {
  const profil = versProfilSponsoring(await exigerProfil());
  exiger(peutVoirSponsors(profil));
  return profil;
}

/**
 * Lecture ouverte à TOUT compte actif, habilité ou non. Réservée à l'indicateur agrégé :
 * aucun nom, aucun contact, aucun montant.
 */
export function avecToutProfil<T extends object>(
  service: (profil: ProfilSponsoring) => Promise<T>,
): Promise<Resultat<T>> {
  return commeMembre<T>(async () => ({
    ok: true,
    ...(await service(versProfilSponsoring(await exigerProfil()))),
  }));
}

/** Lecture sans entrée, pour un compte habilité. */
export function avecProfilSponsoring<T extends object>(
  service: (profil: ProfilSponsoring) => Promise<T>,
): Promise<Resultat<T>> {
  return commeMembre<T>(async () => ({ ok: true, ...(await service(await exigerHabilite())) }));
}

/**
 * Lecture : ne rafraîchit rien, donc utilisable pendant le rendu d'une page.
 * `champ` nomme l'entrée quand elle est une valeur simple (ex. un identifiant).
 */
export function lectureSponsoring<S extends z.ZodType, T extends object>(
  schema: S,
  entree: unknown,
  service: (donnees: z.output<S>, profil: ProfilSponsoring) => Promise<T>,
  champ?: string,
): Promise<Resultat<T>> {
  return commeMembre<T>(async () => {
    const profil = await exigerHabilite();
    const lu = lire(schema, entree, champ);
    if (!lu.ok) return lu;
    return { ok: true, ...(await service(lu.valeur, profil)) };
  });
}

/**
 * Écriture : comme `lectureSponsoring`, puis rafraîchit l'espace du comité en cas de
 * succès. Les pages publiques ne sont pas rafraîchies ici.
 */
export function ecritureSponsoring<S extends z.ZodType, T extends object>(
  schema: S,
  entree: unknown,
  service: (donnees: z.output<S>, profil: ProfilSponsoring) => Promise<T>,
  champ?: string,
): Promise<Resultat<T>> {
  return commeMembre<T>(async () =>
    rafraichir(await lectureSponsoring(schema, entree, service, champ)),
  );
}
