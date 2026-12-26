// Jeton d'un lien de désabonnement : `<contact>.<signature>`, ou `<contact>.<contact>.<signature>`
// pour un message WhatsApp (le numéro, puis l'adresse de la même fiche).
//
// Les identifiants sont aléatoires : le jeton ne laisse lire aucune donnée personnelle. La
// signature les couvre tous : un jeton ne désabonne que les contacts pour lesquels il a été
// émis. Il n'expire pas, car un lien doit rester utilisable des mois après l'envoi du message.
import { createHmac, timingSafeEqual } from "node:crypto";

import { LONGUEUR_MIN_SECRET } from "@/server/auth/configuration";

const UUID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const FORMAT = new RegExp(`^(${UUID}(?:\\.${UUID})?)\\.([\\w-]{43})$`);

/**
 * Clés admises ; la première signe. Liste vide : aucun secret utilisable.
 *
 * - `DESABONNEMENT_SECRET`, s'il compte au moins 32 caractères ;
 * - à défaut, une clé dérivée de `SESSION_SECRET`. Le libellé « communication:desabonnement »
 *   la sépare de celle des sessions : un jeton de l'un ne vaut rien pour l'autre. Elle reste
 *   admise ensuite, pour que les liens envoyés avant l'ajout du secret dédié fonctionnent.
 */
function cles(): Buffer[] {
  return [process.env.DESABONNEMENT_SECRET, process.env.SESSION_SECRET]
    .filter((secret) => secret !== undefined && secret.trim().length >= LONGUEUR_MIN_SECRET)
    .map((secret) =>
      createHmac("sha256", secret!).update("communication:desabonnement").digest(),
    );
}

export const signaturePossible = (): boolean => cles().length > 0;

const signature = (contacts: string, cle: Buffer) =>
  createHmac("sha256", cle).update(contacts).digest("base64url");

/** Lève une erreur si aucun secret n'est utilisable. */
export function signerDesabonnement(...contactIds: [string, string?]): string {
  const [cle] = cles();
  if (!cle) throw new Error("Aucun secret pour signer les liens de désabonnement.");
  const contacts = contactIds.filter(Boolean).join(".");
  return `${contacts}.${signature(contacts, cle)}`;
}

/** Identifiants des contacts si le jeton est authentique, sinon une liste vide. */
export function verifierDesabonnement(jeton: unknown): string[] {
  const parties = typeof jeton === "string" ? FORMAT.exec(jeton) : null;
  if (!parties) return [];
  const [, contacts, recue] = parties;
  const authentique = cles().some((cle) =>
    timingSafeEqual(Buffer.from(recue), Buffer.from(signature(contacts, cle))),
  );
  return authentique ? contacts.split(".") : [];
}
