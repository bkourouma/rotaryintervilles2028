// Enveloppe des actions du comité : garde, erreurs et lecture des entrées.
import { revalidatePath } from "next/cache";
import type { z } from "zod";

import { AccesRefuseError } from "@/server/erreurs";
import { ERREUR_INATTENDUE, ErreurMetier } from "@/server/inscriptions/executer";
import { echec, erreursZod, type Erreurs, type Resultat } from "@/server/types";

import { requireAdmin, requireAdministrateur, type CompteConnecte } from "./garde";

type Traitement<T extends object> = (
  compte: CompteConnecte,
) => Promise<Resultat<NoInfer<T>>>;

async function executer<T extends object>(
  garde: () => Promise<CompteConnecte>,
  traitement: Traitement<T>,
): Promise<Resultat<T>> {
  try {
    return await traitement(await garde());
  } catch (erreur) {
    if (erreur instanceof AccesRefuseError) return echec(erreur.message);
    if (erreur instanceof ErreurMetier) {
      return { ok: false, erreurs: { [erreur.champ]: [erreur.message] } };
    }
    // Ni message ni pile : une erreur Prisma peut reprendre les données saisies.
    const type = erreur instanceof Error ? erreur.name : typeof erreur;
    const code =
      typeof erreur === "object" && erreur !== null && "code" in erreur ? String(erreur.code) : "";
    console.error(`[action admin] erreur inattendue : ${type} ${code}`.trimEnd());
    return echec(ERREUR_INATTENDUE);
  }
}

/** Exécute `traitement` pour tout membre connecté, sinon refuse. */
export function commeMembre<T extends object>(
  traitement: Traitement<T>,
): Promise<Resultat<T>> {
  return executer(requireAdmin, traitement);
}

/** Exécute `traitement` pour le seul rôle ADMINISTRATEUR, sinon refuse. */
export function commeAdministrateur<T extends object>(
  traitement: Traitement<T>,
): Promise<Resultat<T>> {
  return executer(requireAdministrateur, traitement);
}

type Lecture<T> = { ok: true; valeur: T } | { ok: false; erreurs: Erreurs };

/** Valide une entrée et nomme le champ fautif. */
export function lire<S extends z.ZodType>(
  schema: S,
  valeur: unknown,
  champ?: string,
): Lecture<z.output<S>> {
  const lu = schema.safeParse(valeur);
  if (lu.success) return { ok: true, valeur: lu.data };
  const erreurs = erreursZod(lu.error);
  if (champ && erreurs._global) {
    erreurs[champ] = erreurs._global;
    delete erreurs._global;
  }
  return { ok: false, erreurs };
}

/** Rafraîchit l'espace du comité après une modification réussie. */
export function rafraichir<T extends object>(resultat: Resultat<T>): Resultat<T> {
  if (resultat.ok) revalidatePath("/admin", "layout");
  return resultat;
}
