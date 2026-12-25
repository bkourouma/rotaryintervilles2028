// Enveloppe des actions et lectures du module : session, profil, validation, erreurs.
//
//   "use server";
//   export async function creerActivite(entree: unknown): Promise<Resultat<{ id: string }>> {
//     return ecritureProjet(creationActiviteSchema, entree, async (donnees, profil) => {
//       exiger(peutCreerActivite(profil, donnees.commission));
//       return activites.creer(donnees, profil);
//     });
//   }
//
// Le service renvoie les champs du succès, sans `ok`. Il refuse en levant :
// - `AccesRefuseError`, par `exiger(…)` de `droits.ts` ;
// - `ErreurMetier(message, champ)` pour une règle métier.
// Toute autre exception donne `ERREUR_INATTENDUE`, sans détail.
//
// La session est vérifiée AVANT la validation : sans elle, rien n'est révélé.
import type { z } from "zod";

import { commeMembre, lire, rafraichir } from "@/server/auth/action";
import type { Resultat } from "@/server/types";

import { exigerProfil, type Profil } from "./profil";

export { ErreurMetier } from "@/server/inscriptions/executer";
export { AccesRefuseError } from "@/server/erreurs";
export type { Resultat } from "@/server/types";

/** Session et profil seulement, pour une lecture sans entrée. */
export function avecProfil<T extends object>(
  service: (profil: Profil) => Promise<T>,
): Promise<Resultat<T>> {
  return commeMembre<T>(async () => ({ ok: true, ...(await service(await exigerProfil())) }));
}

/**
 * Lecture : ne rafraîchit rien, donc utilisable pendant le rendu d'une page.
 * `champ` nomme l'entrée quand elle est une valeur simple (ex. un identifiant).
 */
export function lectureProjet<S extends z.ZodType, T extends object>(
  schema: S,
  entree: unknown,
  service: (donnees: z.output<S>, profil: Profil) => Promise<T>,
  champ?: string,
): Promise<Resultat<T>> {
  return commeMembre<T>(async () => {
    const profil = await exigerProfil();
    const lu = lire(schema, entree, champ);
    if (!lu.ok) return lu;
    return { ok: true, ...(await service(lu.valeur, profil)) };
  });
}

/** Écriture : comme `lectureProjet`, puis rafraîchit l'espace du comité en cas de succès. */
export function ecritureProjet<S extends z.ZodType, T extends object>(
  schema: S,
  entree: unknown,
  service: (donnees: z.output<S>, profil: Profil) => Promise<T>,
  champ?: string,
): Promise<Resultat<T>> {
  return commeMembre<T>(async () =>
    rafraichir(await lectureProjet(schema, entree, service, champ)),
  );
}
