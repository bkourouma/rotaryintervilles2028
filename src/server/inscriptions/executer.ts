// Enveloppe commune des actions publiques : validation de l'entrée et erreurs.
import type { z } from "zod";

import { echec, erreursZod, type Resultat } from "@/server/types";

export const ERREUR_INATTENDUE =
  "Une erreur est survenue. Veuillez réessayer dans quelques instants.";

/** Refus prévu par une règle métier, affichable tel quel. */
export class ErreurMetier extends Error {
  constructor(
    message: string,
    readonly champ = "_global",
  ) {
    super(message);
    this.name = "ErreurMetier";
  }
}

/** Valide `entree`, exécute `service` et ne laisse jamais sortir d'exception. */
export async function executerAction<S extends z.ZodType, T extends object>(
  nom: string,
  schema: S,
  entree: unknown,
  service: (donnees: z.output<S>) => Promise<T>,
): Promise<Resultat<T>> {
  try {
    const lecture = schema.safeParse(entree);
    if (!lecture.success) return { ok: false, erreurs: erreursZod(lecture.error) };
    return { ok: true, ...(await service(lecture.data)) };
  } catch (erreur) {
    if (erreur instanceof ErreurMetier) {
      return { ok: false, erreurs: { [erreur.champ]: [erreur.message] } };
    }
    // Ni message ni pile : une erreur Prisma peut reprendre les données saisies.
    const type = erreur instanceof Error ? erreur.name : typeof erreur;
    const code =
      typeof erreur === "object" && erreur !== null && "code" in erreur
        ? String(erreur.code)
        : "";
    console.error(`[action ${nom}] erreur inattendue : ${type} ${code}`.trimEnd());
    return echec(ERREUR_INATTENDUE);
  }
}
