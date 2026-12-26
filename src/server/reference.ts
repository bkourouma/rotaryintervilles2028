import { randomBytes, randomInt } from "node:crypto";

// Sans caractères ambigus : ni 0/O, ni 1/I/L.
export const ALPHABET_REFERENCE = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export type PrefixeReference = "DAL" | "CLB";

function genererReference(prefixe: PrefixeReference): string {
  let suffixe = "";
  for (let i = 0; i < 8; i++) {
    suffixe += ALPHABET_REFERENCE[randomInt(ALPHABET_REFERENCE.length)];
  }
  return `${prefixe}-${suffixe}`;
}

export const genererReferenceDossier = () => genererReference("DAL");
export const genererReferenceClub = () => genererReference("CLB");

/** Identifiant de transaction non devinable, alphanumérique (32 caractères). */
export function genererTransactionId(): string {
  return randomBytes(16).toString("hex").toUpperCase();
}

/** Violation d'une contrainte d'unicité Prisma. */
export function estCollisionUnicite(erreur: unknown): boolean {
  return (
    typeof erreur === "object" &&
    erreur !== null &&
    "code" in erreur &&
    erreur.code === "P2002"
  );
}

/**
 * Exécute `creer` avec une nouvelle référence, et recommence en cas de collision
 * d'unicité. `creer` doit englober toute la transaction et régénérer elle-même
 * tout autre identifiant unique.
 *
 *   await avecReferenceUnique(genererReferenceDossier, (reference) =>
 *     db.dossierInscription.create({ data: { reference, ... } }));
 */
export async function avecReferenceUnique<T>(
  generer: () => string,
  creer: (reference: string) => Promise<T>,
  essais = 5,
): Promise<T> {
  for (let essai = 1; ; essai++) {
    try {
      return await creer(generer());
    } catch (erreur) {
      if (essai >= essais || !estCollisionUnicite(erreur)) throw erreur;
    }
  }
}
