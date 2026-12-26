import { db } from "@/server/db";
import type { StatutDossier } from "@/server/validation/constantes";

export interface Cible {
  genre: "dossier" | "club";
  id: string;
  reference: string;
  email: string;
  nom: string;
  prenoms: string;
  telephone: string;
  montantFcfa: number;
  statut: StatutDossier;
}

/**
 * Retrouve un dossier ou une inscription de club à partir de sa référence et de
 * l'e-mail du payeur (dossier) ou du contact (club). Renvoie `null` sans dire
 * lequel des deux ne correspond pas.
 */
export async function trouverCible(
  reference: string,
  email: string,
): Promise<Cible | null> {
  const ref = reference.trim().toUpperCase();
  const courriel = email.trim().toLowerCase();

  if (ref.startsWith("DAL-")) {
    const d = await db.dossierInscription.findUnique({ where: { reference: ref } });
    if (!d || d.payeurEmail.toLowerCase() !== courriel) return null;
    return {
      genre: "dossier",
      id: d.id,
      reference: d.reference,
      email: d.payeurEmail,
      nom: d.payeurNom,
      prenoms: d.payeurPrenoms,
      telephone: d.payeurTelephone,
      montantFcfa: d.montantTotalFcfa,
      statut: d.statut,
    };
  }

  if (ref.startsWith("CLB-")) {
    const c = await db.inscriptionClub.findUnique({ where: { reference: ref } });
    if (!c || c.contactEmail.toLowerCase() !== courriel) return null;
    return {
      genre: "club",
      id: c.id,
      reference: c.reference,
      email: c.contactEmail,
      nom: c.contactNom,
      prenoms: c.contactPrenoms,
      telephone: c.contactTelephone,
      montantFcfa: c.montantFcfa,
      statut: c.statut,
    };
  }

  return null;
}
