// Enveloppe des actions et lectures du module : celle de la gestion de projet, avec un
// profil qui porte aussi l'habilitation « sponsoring » (elle ouvre le détail par
// entreprise). Même usage que `src/server/projet/action.ts` :
//
//   "use server";
//   export async function saisirRecette(entree: unknown): Promise<Resultat<{ id: string }>> {
//     return ecritureBudget(saisieRecetteSchema, entree, (donnees, profil) => {
//       exiger(peutSaisirRecette(profil));
//       return recettes.saisir(donnees, profil);
//     });
//   }
//
// L'enveloppe ne vérifie que la session : chaque service vérifie ses droits.
import type { z } from "zod";

import { avecProfil, ecritureProjet, lectureProjet } from "@/server/projet/action";
import type { Resultat } from "@/server/types";

import { versProfilSponsoring, type ProfilSponsoring } from "./droits";

export { ErreurMetier } from "@/server/inscriptions/executer";
export { AccesRefuseError } from "@/server/erreurs";
export type { Resultat } from "@/server/types";
export type { ProfilSponsoring } from "./droits";
// Pour les routes d'export.
export { profilSponsoringConnecte } from "@/server/sponsors/action";

/** Lecture sans entrée. */
export function avecProfilBudget<T extends object>(
  service: (profil: ProfilSponsoring) => Promise<T>,
): Promise<Resultat<T>> {
  return avecProfil((profil) => service(versProfilSponsoring(profil)));
}

/** Lecture : ne rafraîchit rien, donc utilisable pendant le rendu d'une page. */
export function lectureBudget<S extends z.ZodType, T extends object>(
  schema: S,
  entree: unknown,
  service: (donnees: z.output<S>, profil: ProfilSponsoring) => Promise<T>,
  champ?: string,
): Promise<Resultat<T>> {
  return lectureProjet(
    schema,
    entree,
    (donnees, profil) => service(donnees, versProfilSponsoring(profil)),
    champ,
  );
}

/** Écriture : comme `lectureBudget`, puis rafraîchit l'espace du comité en cas de succès. */
export function ecritureBudget<S extends z.ZodType, T extends object>(
  schema: S,
  entree: unknown,
  service: (donnees: z.output<S>, profil: ProfilSponsoring) => Promise<T>,
  champ?: string,
): Promise<Resultat<T>> {
  return ecritureProjet(
    schema,
    entree,
    (donnees, profil) => service(donnees, versProfilSponsoring(profil)),
    champ,
  );
}
