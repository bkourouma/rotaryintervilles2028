// Contacts désabonnés, enregistrés par VALEUR normalisée (adresse en minuscules, numéro
// E.164) et non par personne : le refus suit l'adresse ou le numéro, quelle que soit la
// fiche (inscrit, club, compte) qui le porte. Il est DURABLE : une nouvelle inscription, même
// avec accord, n'y change rien, car le formulaire public ne prouve pas à qui est le contact
// saisi. Seul un administrateur le lève : `retablirContact`, dans `index.ts`.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { telephoneSchema } from "@/server/validation/commun";

/** `db`, ou `tx` : `db` est refusé à l'intérieur d'une transaction. */
export type ClientContacts = Pick<Prisma.TransactionClient, "contactCommunication">;

/** Forme sous laquelle une adresse est enregistrée et comparée. */
export const normaliserEmail = (email: string): string => email.trim().toLowerCase();

/** Numéro E.164, ou `null` s'il est absent ou invalide. */
export function normaliserTelephone(telephone: string | null): string | null {
  const lu = telephoneSchema.safeParse(telephone ?? "");
  return lu.success ? lu.data : null;
}

/** SQLite borne le nombre de paramètres d'une requête. */
const TAILLE_TRANCHE = 500;

/**
 * Parmi ces adresses et ces numéros, mêlés, ceux qui sont désabonnés, sous leur forme
 * normalisée. Un numéro ne contient jamais « @ » : les deux ne se confondent pas.
 */
export async function contactsDesabonnes(
  contacts: Iterable<string | null>,
  client: ClientContacts = db,
): Promise<Set<string>> {
  const valeurs = [...new Set(Array.from(contacts, normaliserContact))].filter(
    (valeur) => valeur !== null,
  );
  const desabonnes = new Set<string>();
  for (let i = 0; i < valeurs.length; i += TAILLE_TRANCHE) {
    const tranche = valeurs.slice(i, i + TAILLE_TRANCHE);
    const trouves = await client.contactCommunication.findMany({
      where: {
        desabonneLe: { not: null },
        OR: [
          { email: { in: tranche.filter((v) => v.includes("@")) } },
          { telephone: { in: tranche.filter((v) => !v.includes("@")) } },
        ],
      },
      select: { email: true, telephone: true },
    });
    for (const { email, telephone } of trouves) desabonnes.add((email ?? telephone)!);
  }
  return desabonnes;
}

/** Forme comparable d'une adresse ou d'un numéro ; `null` : ni l'une ni l'autre. */
export function normaliserContact(contact: string | null): string | null {
  return contact?.includes("@") ? normaliserEmail(contact) : normaliserTelephone(contact);
}

/** Clé unique d'un contact déjà normalisé. */
export const cleContact = (contact: string): { email: string } | { telephone: string } =>
  contact.includes("@") ? { email: contact } : { telephone: contact };
