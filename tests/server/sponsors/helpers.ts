/**
 * Socle des tests des modules sponsors et budget. À importer EN PREMIER. Il s'appuie sur
 * `../documents/helpers` (base isolée, comptes fictifs, session simulée, documents), dont
 * il réexporte tout : un test n'importe que ce fichier.
 *
 * En-tête à recopier dans chaque fichier de test qui appelle une action ou une route :
 *
 *   import { entreprise, habiliteSponsoring, seConnecter, viderSponsors } from "./helpers";
 *
 *   vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
 *   vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
 *
 *   beforeEach(viderSponsors);
 *
 * - Comptes : `administrateur()`, `habiliteSponsoring()`, `tresorier()`, et
 *   `sansCommission()` pour un compte simple.
 * - `profilDe(compte)` donne le `ProfilSponsoring` relu en base ; `profil(…)` en fabrique
 *   un sans base, pour les règles pures.
 * - Les fabriques écrivent en base sans passer par les services ni les droits, et
 *   n'enregistrent AUCUN fichier sur le disque. Tout y est manifestement fictif.
 */
import { compte, profil as profilProjet, viderDocuments } from "../documents/helpers";

import { randomBytes } from "node:crypto";

import type { Prisma } from "@/generated/prisma/client";
import { CATEGORIES_RECETTE_INITIALES } from "@/server/budget/constantes";
import { cleEntreprise } from "@/server/sponsors/constantes";
import type { ProfilSponsoring } from "@/server/sponsors/droits";

export * from "../documents/helpers";

const base = async () => (await import("@/server/db")).db;

/**
 * Vide les tables des sponsors ET du budget, puis toutes les autres, et ferme la session.
 * Les catégories de recettes reviennent à celles de la migration.
 *
 * Un arrêté des comptes ne s'efface pas : ses déclencheurs sont retirés le temps du
 * vidage, puis recréés tels que la migration les a écrits. Tout est dans une transaction :
 * un échec les laisse en place.
 */
export async function viderSponsors(): Promise<void> {
  const db = await base();
  const declencheurs = await db.$queryRaw<{ name: string; sql: string }[]>`
    SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'ArreteComptes'`;
  // Les enfants d'abord : la plupart des liens sont en Restrict.
  await db.$transaction([
    db.pieceSponsor.deleteMany(),
    db.contrepartieSponsor.deleteMany(),
    db.echangeSponsor.deleteMany(),
    db.versementSponsor.deleteMany(),
    db.engagementSponsor.deleteMany(),
    db.conversionDemande.deleteMany(),
    db.changementEtape.deleteMany(),
    db.contactSponsor.deleteMany(),
    // Les déclinaisons suivent leur logo.
    db.logoSponsor.deleteMany(),
    db.entreprise.deleteMany(),
    db.reglageSponsoring.deleteMany(),
    db.recetteManuelle.deleteMany(),
    db.previsionRecette.deleteMany(),
    db.categorieRecette.deleteMany(),
    db.categorieRecette.createMany({ data: [...CATEGORIES_RECETTE_INITIALES] }),
    db.exerciceBudget.deleteMany(),
    ...declencheurs.map(({ name }) => db.$executeRawUnsafe(`DROP TRIGGER "${name}"`)),
    db.arreteComptes.deleteMany(),
    ...declencheurs.map(({ sql }) => db.$executeRawUnsafe(sql)),
  ]);
  await viderDocuments();
}

// --- Comptes ---

/** Compte MEMBRE habilité « sponsoring », sans commission ni trésorerie. */
export async function habiliteSponsoring(surcharges: Parameters<typeof compte>[0] = {}) {
  const { id } = await compte({ nom: "Habilité Fictif", ...surcharges });
  return (await base()).compteComite.update({ where: { id }, data: { sponsoring: true } });
}

export async function profilDe({ id }: { id: string }): Promise<ProfilSponsoring> {
  const { chargerProfil } = await import("@/server/projet/profil");
  const { versProfilSponsoring } = await import("@/server/sponsors/droits");
  const trouve = await chargerProfil(id);
  if (!trouve) throw new Error("Compte de test introuvable.");
  return versProfilSponsoring(trouve);
}

/** Profil sans base : actif, MEMBRE, sans commission, trésorerie ni sponsoring. */
export function profil(surcharges: Partial<ProfilSponsoring> = {}): ProfilSponsoring {
  return { ...profilProjet(), sponsoring: false, ...surcharges };
}

// --- Sponsors ---

let numero = 0;

/** « Société Fictive n° N », IDENTIFIE. `cle` suit la raison sociale. */
export async function entreprise(
  surcharges: Partial<Prisma.EntrepriseUncheckedCreateInput> & { creeParId: string },
) {
  numero += 1;
  const { raisonSociale = `Société Fictive n° ${numero}` } = surcharges;
  return (await base()).entreprise.create({
    data: {
      raisonSociale,
      cle: cleEntreprise(raisonSociale),
      origine: "DEMARCHAGE",
      ...surcharges,
    },
  });
}

/** Enregistrement seul : les fichiers des deux déclinaisons n'existent pas. */
export async function logoSponsor(
  surcharges: Partial<Prisma.LogoSponsorUncheckedCreateInput> & { entrepriseId: string },
) {
  const declinaison = (taille: string, largeur: number) => ({
    taille,
    nomStockage: randomBytes(16).toString("hex"),
    largeur,
    hauteur: largeur / 2,
    tailleOctets: 1024,
  });
  return (await base()).logoSponsor.create({
    data: {
      id: randomBytes(16).toString("hex"),
      declinaisons: { create: [declinaison("fictive-petite", 200), declinaison("fictive-grande", 400)] },
      ...surcharges,
    },
    include: { declinaisons: true },
  });
}

/** Contact non principal, avec une adresse unique. */
export async function contactSponsor(
  surcharges: Partial<Prisma.ContactSponsorUncheckedCreateInput> & { entrepriseId: string },
) {
  numero += 1;
  return (await base()).contactSponsor.create({
    data: {
      nom: "Contact",
      prenoms: "Fictif",
      email: `contact-${numero}@example.test`,
      ...surcharges,
    },
  });
}

/** Demande de partenariat reçue par le formulaire public, non convertie. */
export async function demandePartenariat(
  surcharges: Partial<Prisma.PartnerRequestUncheckedCreateInput> = {},
) {
  numero += 1;
  return (await base()).partnerRequest.create({
    data: {
      organisation: `Société Fictive n° ${numero}`,
      nomContact: "Contact Fictif",
      email: `demande-${numero}@example.test`,
      telephone: "+2250700000004",
      formatInteret: "STAND_VILLAGE",
      message: "Message fictif.",
      ...surcharges,
    },
  });
}

/** En numéraire, 1 000 FCFA promis, sauf si `nature` vaut EN_NATURE. */
export async function engagement(
  surcharges: Partial<Prisma.EngagementSponsorUncheckedCreateInput> & { entrepriseId: string },
) {
  return (await base()).engagementSponsor.create({
    data: {
      format: "PARTENARIAT_EVENEMENT",
      nature: "NUMERAIRE",
      ...(surcharges.nature === "EN_NATURE"
        ? { description: "Apport fictif", valeurEstimeeFcfa: 1000 }
        : { montantPromisFcfa: 1000 }),
      ...surcharges,
    },
  });
}

/** Versement attendu, sans réception. */
export async function versement(
  surcharges: Partial<Prisma.VersementSponsorUncheckedCreateInput> & { entrepriseId: string },
) {
  return (await base()).versementSponsor.create({
    data: { montantAttenduFcfa: 100, datePrevue: "2027-06-30", ...surcharges },
  });
}

/** Réception saisie, sans justificatif, non validée. Le montant reçu suit l'attendu. */
export function versementRecu({
  montantAttenduFcfa = 100,
  ...surcharges
}: Parameters<typeof versement>[0] & { recuSaisiParId: string }) {
  return versement({
    montantAttenduFcfa,
    montantRecuFcfa: montantAttenduFcfa,
    dateReception: "2027-06-15",
    moyen: "VIREMENT",
    ...surcharges,
  });
}

/** Réception validée, donc encaissée. */
export function versementValide(
  surcharges: Parameters<typeof versementRecu>[0] & { valideParId: string },
) {
  return versementRecu({ valideLe: new Date(), ...surcharges });
}

/** Appel, sans relance. */
export async function echange(
  surcharges: Partial<Prisma.EchangeSponsorUncheckedCreateInput> & {
    entrepriseId: string;
    auteurId: string;
  },
) {
  return (await base()).echangeSponsor.create({
    data: { date: "2027-03-10", type: "APPEL", resume: "Échange fictif.", ...surcharges },
  });
}

/** À faire, sans échéance ni responsable. */
export async function contrepartie(
  surcharges: Partial<Prisma.ContrepartieSponsorUncheckedCreateInput> & { entrepriseId: string },
) {
  return (await base()).contrepartieSponsor.create({
    data: { libelle: "Contrepartie fictive", ...surcharges },
  });
}

/**
 * Justificatif ou preuve, SANS fichier sur le disque ni trace au journal. Donner exactement
 * un parent : `versementId` ou `contrepartieId`.
 */
export async function pieceSponsor(
  surcharges: Partial<Prisma.PieceSponsorUncheckedCreateInput> & { auteurId: string },
) {
  return (await base()).pieceSponsor.create({
    data: {
      nomStockage: randomBytes(16).toString("hex"),
      nomOrigine: "justificatif-fictif.pdf",
      typeMime: "application/pdf",
      tailleOctets: 1024,
      ...surcharges,
    },
  });
}

/** Objectif global du sponsoring. */
export async function objectifSponsoring(objectifFcfa: number, modifieParId: string) {
  return (await base()).reglageSponsoring.create({ data: { objectifFcfa, modifieParId } });
}
