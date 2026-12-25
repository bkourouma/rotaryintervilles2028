// Messages de contact et demandes de partenariat.
import { db } from "@/server/db";
import type { DonneesContact, DonneesPartenariat } from "@/server/validation/messages";

/** Pot de miel : un champ `siteWeb` rempli trahit un robot. */
export function estRobot(entree: unknown): boolean {
  if (typeof entree !== "object" || entree === null || !("siteWeb" in entree)) {
    return false;
  }
  const { siteWeb } = entree;
  return siteWeb !== undefined && siteWeb !== null && siteWeb !== "";
}

// Champs recopiés un à un : `siteWeb` n'est jamais stocké.
export async function enregistrerContact(d: DonneesContact): Promise<object> {
  await db.contactMessage.create({
    data: {
      nom: d.nom,
      prenoms: d.prenoms,
      email: d.email,
      telephone: d.telephone,
      sujet: d.sujet,
      message: d.message,
    },
  });
  return {};
}

export async function enregistrerPartenariat(d: DonneesPartenariat): Promise<object> {
  await db.partnerRequest.create({
    data: {
      organisation: d.organisation,
      nomContact: d.nomContact,
      fonction: d.fonction,
      email: d.email,
      telephone: d.telephone,
      formatInteret: d.formatInteret,
      message: d.message,
    },
  });
  return {};
}
