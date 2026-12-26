// Faits annoncés après une action. Chaque module déclare les siens dans son dossier avec
// `declarerFaits` ; ce socle n’en connaît aucun. La preuve que l’action a eu lieu est dans
// `temoin.ts`.
import type { TypeBandeau } from "@/components/ui/Bandeau";

export interface Fait {
  type: TypeBandeau;
  titre: string;
  detail: string;
}

/** Fait issu d’un registre : le seul qu’une action ou une route peut annoncer. */
export interface FaitDeclare extends Fait {
  /** Module, point, clé du registre : `comptes.compte-cree`. */
  code: `${string}.${string}`;
}

/** Texte fixe, ou calculé d’après des références non sensibles (nombre, numéro de version). */
type Definition = Fait | ((...references: never[]) => Fait);

type Registre<D> = {
  readonly [Cle in keyof D]: D[Cle] extends (...references: infer R) => Fait
    ? (...references: R) => FaitDeclare
    : FaitDeclare;
};

/** Registre des faits d’un module. Les textes sont écrits côté serveur, jamais dans l’adresse. */
export function declarerFaits<D extends Record<string, Definition>>(
  module: string,
  definitions: D,
): Registre<D> {
  const declares = Object.entries<Definition>(definitions).map(([cle, definition]) => {
    const code = `${module}.${cle}`;
    return [
      cle,
      typeof definition === "function"
        ? (...references: never[]) => ({ ...definition(...references), code })
        : { ...definition, code },
    ];
  });
  return Object.fromEntries(declares) as Registre<D>;
}
