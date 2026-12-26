// Notifications de Meta : abonnement, signature et statuts de livraison.
//
// Documentation lue le 25/12/2026 (developers.facebook.com/documentation/business-messaging/
// whatsapp) : webhooks/overview, webhooks/create-webhook-endpoint,
// webhooks/reference/messages/status.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

import { db } from "@/server/db";

import type { StatutLivraison } from "../constantes";
import { jetonAbonnement } from "./configuration";

// --- Abonnement ---

const empreinte = (valeur: string) => createHash("sha256").update(valeur).digest();

/** Valeur à renvoyer à Meta pour confirmer l'adresse, ou `null` si la demande est refusée. */
export function confirmerAbonnement(parametres: URLSearchParams): string | null {
  const attendu = jetonAbonnement();
  const recu = parametres.get("hub.verify_token");
  if (!attendu || recu === null) return null;
  // Empreintes de même longueur : la comparaison ne révèle rien par sa durée.
  if (!timingSafeEqual(empreinte(recu), empreinte(attendu))) return null;
  if (parametres.get("hub.mode") !== "subscribe") return null;
  const defi = parametres.get("hub.challenge") ?? "";
  return /^[\w-]{1,200}$/.test(defi) ? defi : null;
}

// --- Signature ---

/** Signature de l'en-tête `X-Hub-Signature-256`, ou `null` si elle est absente ou mal formée. */
export function lireSignature(enTete: string | null): Buffer | null {
  const hexadecimal = /^sha256=([0-9a-f]{64})$/i.exec(enTete ?? "")?.[1];
  return hexadecimal ? Buffer.from(hexadecimal, "hex") : null;
}

/** `corps` : les octets reçus, tels quels. Un secret vide n'authentifie rien. */
export function signatureValide(corps: Uint8Array, signature: Buffer, secret: string): boolean {
  if (!secret) return false;
  return timingSafeEqual(createHmac("sha256", secret).update(corps).digest(), signature);
}

// --- Statuts de livraison ---

const STATUTS_META: Record<string, StatutLivraison | undefined> = {
  sent: "ENVOYE",
  delivered: "DISTRIBUE",
  read: "LU",
  failed: "ECHEC",
};

/**
 * Un statut ne remplace que ceux qui le précèdent ici : le résultat ne dépend ni de l'ordre
 * d'arrivée ni des répétitions. ECHEC l'emporte sur ENVOYE, mais jamais sur la preuve que le
 * message est arrivé.
 */
const PROGRESSION: readonly StatutLivraison[] = ["ENVOYE", "ECHEC", "DISTRIBUE", "LU"];
const rang = (statut: StatutLivraison | null) => (statut ? PROGRESSION.indexOf(statut) : -1);

const liste = z.array(z.unknown()).catch([]);
const notificationSchema = z.object({
  object: z.literal("whatsapp_business_account"),
  entry: liste,
});
const entreeSchema = z.object({ changes: liste });
const changementSchema = z.object({
  field: z.literal("messages"),
  value: z.object({ statuses: liste }),
});
const statutSchema = z.object({
  id: z.string().min(1).max(500),
  status: z.string(),
  // Secondes depuis 1970.
  timestamp: z.string().regex(/^\d{1,11}$/),
});

/** Ne garde que les éléments lisibles : un élément inattendu n'empêche pas de lire les autres. */
const lisibles = <T>(schema: z.ZodType<T>, valeurs: unknown[]): T[] =>
  valeurs.flatMap((valeur) => {
    const lu = schema.safeParse(valeur);
    return lu.success ? [lu.data] : [];
  });

interface Livraison {
  statut: StatutLivraison;
  date: Date;
}

/** Statut le plus avancé de chaque message. Ni numéro, ni nom, ni message reçu n'en sort. */
function lireLivraisons(notification: unknown): Map<string, Livraison> {
  const livraisons = new Map<string, Livraison>();
  const statuts = lisibles(notificationSchema, [notification])
    .flatMap(({ entry }) => lisibles(entreeSchema, entry))
    .flatMap(({ changes }) => lisibles(changementSchema, changes))
    .flatMap(({ value }) => lisibles(statutSchema, value.statuses));
  for (const { id, status, timestamp } of statuts) {
    const statut = Object.hasOwn(STATUTS_META, status) ? STATUTS_META[status] : undefined;
    if (!statut || rang(statut) <= rang(livraisons.get(id)?.statut ?? null)) continue;
    livraisons.set(id, { statut, date: new Date(Number(timestamp) * 1000) });
  }
  return livraisons;
}

/** Applique les statuts d'une notification AUTHENTIFIÉE. Un message inconnu est ignoré. */
export async function appliquerLivraisons(notification: unknown): Promise<void> {
  const livraisons = lireLivraisons(notification);
  if (livraisons.size === 0) return;
  const connus = await db.destinataireCampagne.findMany({
    where: { identifiantExterne: { in: [...livraisons.keys()] } },
    select: { identifiantExterne: true },
  });
  for (const { identifiantExterne } of connus) {
    const { statut, date } = livraisons.get(identifiantExterne!)!;
    // La condition fait partie de l'écriture : une notification simultanée ne peut pas
    // s'intercaler. Chaque ligne se suffit : une notification interrompue sera renvoyée.
    await db.destinataireCampagne.updateMany({
      where: {
        identifiantExterne,
        OR: [
          { statutLivraison: null },
          { statutLivraison: { in: PROGRESSION.slice(0, rang(statut)) } },
        ],
      },
      data: { statutLivraison: statut, livraisonLe: date },
    });
  }
}
