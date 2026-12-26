"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer
// par `commeMembre`, qui vérifie la session avant toute lecture ou écriture.
import * as clubs from "@/server/admin/clubs";
import * as dossiers from "@/server/admin/dossiers";
import * as messages from "@/server/admin/messages";
import * as paiements from "@/server/admin/paiements";
import type { Page } from "@/server/admin/pagination";
import {
  filtresClubsSchema,
  filtresDossiersSchema,
  identifiantSchema,
  motifSchema,
  paginationSchema,
  referenceAdminSchema,
} from "@/server/admin/schemas";
import { calculerStatistiques, type Statistiques } from "@/server/admin/statistiques";
import { commeMembre, lire, rafraichir } from "@/server/auth/action";
import * as comite from "@/server/paiement/comite";
import { exiger } from "@/server/projet/droits";
import { chargerProfil } from "@/server/projet/profil";
import { peutVoirSponsors, versProfilSponsoring } from "@/server/sponsors/droits";
import { echec, type Resultat } from "@/server/types";
import type { StatutPaiement } from "@/server/validation/constantes";

export async function listerDossiers(
  filtres?: unknown,
): Promise<Resultat<Page<dossiers.DossierResume>>> {
  return commeMembre(async () => {
    const lu = lire(filtresDossiersSchema, filtres ?? {});
    if (!lu.ok) return lu;
    return { ok: true, ...(await dossiers.listerDossiers(lu.valeur)) };
  });
}

export async function listerInscriptionsClub(
  filtres?: unknown,
): Promise<Resultat<Page<clubs.ClubResume>>> {
  return commeMembre(async () => {
    const lu = lire(filtresClubsSchema, filtres ?? {});
    if (!lu.ok) return lu;
    return { ok: true, ...(await clubs.listerClubs(lu.valeur)) };
  });
}

export async function detailDossier(
  reference: unknown,
): Promise<Resultat<dossiers.DetailDossier>> {
  return commeMembre(async () => {
    const lu = lire(referenceAdminSchema, reference, "reference");
    if (!lu.ok) return lu;
    const detail = await dossiers.detailDossier(lu.valeur);
    return detail ? { ok: true, ...detail } : echec("Dossier introuvable.");
  });
}

export async function detailInscriptionClub(
  reference: unknown,
): Promise<Resultat<clubs.DetailClub>> {
  return commeMembre(async () => {
    const lu = lire(referenceAdminSchema, reference, "reference");
    if (!lu.ok) return lu;
    const detail = await clubs.detailClub(lu.valeur);
    return detail ? { ok: true, ...detail } : echec("Inscription de club introuvable.");
  });
}

export async function listerPaiementsAVerifier(
  pagination?: unknown,
): Promise<Resultat<Page<paiements.PaiementAVerifier>>> {
  return commeMembre(async () => {
    const lu = lire(paginationSchema, pagination ?? {});
    if (!lu.ok) return lu;
    return { ok: true, ...(await paiements.listerPaiementsAVerifier(lu.valeur)) };
  });
}

export async function validerPaiement(
  paiementId: unknown,
): Promise<Resultat<{ reference: string }>> {
  return commeMembre(async ({ acteur }) => {
    const id = lire(identifiantSchema, paiementId, "paiementId");
    if (!id.ok) return id;
    return rafraichir(await comite.validerPaiementDeclare(id.valeur, acteur));
  });
}

export async function refuserPaiement(
  paiementId: unknown,
  motif?: unknown,
): Promise<Resultat<{ reference: string }>> {
  return commeMembre(async ({ acteur }) => {
    const id = lire(identifiantSchema, paiementId, "paiementId");
    if (!id.ok) return id;
    const raison = lire(motifSchema, motif, "motif");
    if (!raison.ok) return raison;
    return rafraichir(await comite.refuserPaiementDeclare(id.valeur, acteur, raison.valeur));
  });
}

/** Relit auprès du prestataire l'état d'un paiement resté sans réponse. */
export async function reverifierPaiement(
  paiementId: unknown,
): Promise<Resultat<{ reference: string; statut: StatutPaiement }>> {
  return commeMembre(async ({ acteur }) => {
    const id = lire(identifiantSchema, paiementId, "paiementId");
    if (!id.ok) return id;
    return rafraichir(await comite.reverifierPaiement(id.valeur, acteur));
  });
}

/** Annule un dossier (`DAL-…`) ou une inscription de club (`CLB-…`). */
export async function annulerParReference(
  reference: unknown,
  motif?: unknown,
): Promise<Resultat<{ reference: string }>> {
  return commeMembre(async ({ acteur }) => {
    const cible = lire(referenceAdminSchema, reference, "reference");
    if (!cible.ok) return cible;
    const raison = lire(motifSchema, motif, "motif");
    if (!raison.ok) return raison;
    return rafraichir(await comite.annulerInscription(cible.valeur, acteur, raison.valeur));
  });
}

export async function statistiques(): Promise<Resultat<Statistiques>> {
  return commeMembre(async () => ({ ok: true, ...(await calculerStatistiques()) }));
}

export async function listerMessagesContact(
  pagination?: unknown,
): Promise<Resultat<Page<messages.MessageContact>>> {
  return commeMembre(async () => {
    const lu = lire(paginationSchema, pagination ?? {});
    if (!lu.ok) return lu;
    return { ok: true, ...(await messages.listerMessagesContact(lu.valeur)) };
  });
}

/** Réservé aux comptes qui voient les sponsors : règle de `@/server/sponsors/droits`. */
export async function listerDemandesPartenariat(
  pagination?: unknown,
): Promise<Resultat<Page<messages.DemandePartenariat>>> {
  return commeMembre(async ({ acteur }) => {
    const profil = await chargerProfil(acteur);
    exiger(profil !== null && peutVoirSponsors(versProfilSponsoring(profil)));
    const lu = lire(paginationSchema, pagination ?? {});
    if (!lu.ok) return lu;
    return { ok: true, ...(await messages.listerDemandesPartenariat(lu.valeur)) };
  });
}
