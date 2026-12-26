// Désabonnement des messages d'INFORMATION. Les messages pratiques liés à une inscription
// ne sont pas concernés. Contrôle : `contacts.ts`.
import { decalage, paginer, type Page } from "@/server/admin/pagination";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { exiger } from "@/server/projet/droits";

import type { CanalMessage } from "../constantes";
import {
  peutDesabonnerContact,
  peutRetablirContact,
  peutVoirDesinscriptions,
  type Profil,
} from "../droits";
import type { DesabonnementContact, RetablissementContact } from "../validation/desinscriptions";
import {
  cleContact,
  normaliserEmail,
  normaliserTelephone,
  type ClientContacts,
} from "./contacts";
import { limiterDesabonnement } from "./debit";
import { signaturePossible, signerDesabonnement, verifierDesabonnement } from "./jeton";

export const MESSAGES_DESABONNEMENT = {
  /** Réponse unique : elle ne dit pas si le lien correspond à quelqu'un. */
  PRIS_EN_COMPTE:
    "Si ce lien est valide, vous ne recevrez plus nos messages d’information. " +
    "Les messages pratiques liés à une inscription continueront de vous parvenir.",
  SITE_NON_CONFIGURE:
    "Le lien de désabonnement ne peut pas être créé\u00A0: l’adresse publique du site (APP_URL) " +
    "n’est pas configurée.",
  SECRET_NON_CONFIGURE:
    "Le lien de désabonnement ne peut pas être créé\u00A0: aucun secret de signature n’est configuré.",
  PAS_DESABONNE: "Ce contact n’est pas désabonné.",
} as const;

/**
 * Lien à placer dans un message d'information. Il vaut pour le moyen de contact qui reçoit
 * le message : par e-mail, l'adresse ; par WhatsApp, le numéro, et l'adresse de la fiche si
 * elle en a une. Crée les contacts au besoin ; les mêmes donnent toujours le même lien.
 * Lève `ErreurMetier` si le site n'est pas configuré.
 */
export async function lienDesabonnement(
  canal: CanalMessage,
  { email, telephone }: { email: string | null; telephone: string | null },
  client: ClientContacts = db,
): Promise<string> {
  const site = process.env.APP_URL?.trim().replace(/\/+$/, "") ?? "";
  if (!/^https?:\/\//.test(site) || !URL.canParse(site)) {
    throw new ErreurMetier(MESSAGES_DESABONNEMENT.SITE_NON_CONFIGURE);
  }
  if (!signaturePossible()) {
    throw new ErreurMetier(MESSAGES_DESABONNEMENT.SECRET_NON_CONFIGURE);
  }
  const contact = async (cle: { email: string } | { telephone: string }) =>
    (
      await client.contactCommunication.upsert({
        where: cle,
        create: cle,
        update: {},
        select: { id: true },
      })
    ).id;
  const adresse = email && normaliserEmail(email);
  const numero = canal === "WHATSAPP" ? normaliserTelephone(telephone) : null;
  // Sans le contact qui reçoit le message, un lien ne tiendrait pas sa promesse.
  if (canal === "WHATSAPP" ? !numero : !adresse) {
    throw new Error("Lien de désabonnement demandé sans le contact du canal.");
  }
  const ids: string[] = [];
  if (numero) ids.push(await contact({ telephone: numero }));
  if (adresse) ids.push(await contact({ email: adresse }));
  return `${site}/desabonnement?jeton=${signerDesabonnement(ids[0], ids[1])}`;
}

/**
 * Service PUBLIC. Idempotent : la date du premier désabonnement est conservée. Un lien
 * n'expire pas : resservi après un rétablissement, il désabonne de nouveau.
 */
export async function desabonner(jeton: unknown): Promise<{ message: string }> {
  await limiterDesabonnement();
  // Panne de configuration, la même pour tous les jetons : ne pas annoncer un succès.
  if (!signaturePossible()) throw new Error("Désabonnement non configuré.");
  const ids = verifierDesabonnement(jeton);
  if (ids.length > 0) {
    await db.contactCommunication.updateMany({
      where: { id: { in: ids }, desabonneLe: null },
      data: { desabonneLe: new Date() },
    });
  }
  return { message: MESSAGES_DESABONNEMENT.PRIS_EN_COMPTE };
}

// Le journal désigne le contact par son identifiant, jamais par sa valeur.

/**
 * Désabonne une adresse OU un numéro, à la demande de la personne. Sans effet, ni trace, si
 * le contact l'est déjà : la première date est conservée.
 */
export function desabonnerContact(
  { contact }: DesabonnementContact,
  profil: Profil,
): Promise<object> {
  exiger(peutDesabonnerContact(profil));
  const cle = cleContact(contact);
  return db.$transaction(async (tx) => {
    const { id } = await tx.contactCommunication.upsert({
      where: cle,
      create: cle,
      update: {},
      select: { id: true },
    });
    const { count } = await tx.contactCommunication.updateMany({
      where: { id, desabonneLe: null },
      data: { desabonneLe: new Date() },
    });
    if (count > 0) {
      await journaliser({ acteur: profil.id, action: "CONTACT_DESABONNE", cible: id }, tx);
    }
    return {};
  });
}

/** Seule levée d'un désabonnement. Ne vaut que pour ce contact, et ne crée aucun accord. */
export function retablirContact(
  { contact, motif }: RetablissementContact,
  profil: Profil,
): Promise<object> {
  exiger(peutRetablirContact(profil));
  return db.$transaction(async (tx) => {
    const trouve = await tx.contactCommunication.findUnique({
      where: cleContact(contact),
      select: { id: true, desabonneLe: true },
    });
    if (!trouve?.desabonneLe) {
      throw new ErreurMetier(MESSAGES_DESABONNEMENT.PAS_DESABONNE, "contact");
    }
    await tx.contactCommunication.update({
      where: { id: trouve.id },
      data: { desabonneLe: null },
    });
    await journaliser(
      { acteur: profil.id, action: "CONTACT_RETABLI", cible: trouve.id, details: motif },
      tx,
    );
    return {};
  });
}

/** Une adresse ou un numéro ; l'autre est `null`. */
export interface Desinscription {
  email: string | null;
  telephone: string | null;
  desabonneLe: Date;
}

/** Adresses et numéros désabonnés, les plus récents d'abord. */
export async function listerDesinscriptions(
  pagination: { page: number; parPage: number },
  profil: Profil,
): Promise<Page<Desinscription>> {
  exiger(peutVoirDesinscriptions(profil));
  const where = { desabonneLe: { not: null } };
  const [contacts, total] = await db.$transaction([
    db.contactCommunication.findMany({
      where,
      orderBy: [{ desabonneLe: "desc" }, { id: "asc" }],
      ...decalage(pagination),
      select: { email: true, telephone: true, desabonneLe: true },
    }),
    db.contactCommunication.count({ where }),
  ]);
  return paginer(
    contacts.map((contact) => ({ ...contact, desabonneLe: contact.desabonneLe! })),
    total,
    pagination,
  );
}
