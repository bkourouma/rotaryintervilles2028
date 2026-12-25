/**
 * Socle des tests du module de gestion de projet : base isolée, fabriques fictives et
 * session simulée. À importer EN PREMIER (il charge `../helpers/base`, qui désigne la
 * base de test avant tout import de `@/server/db`).
 *
 * En-tête à recopier dans chaque fichier de test qui appelle une action ou une route :
 *
 *   import { responsable, seConnecter, viderProjet } from "./helpers";
 *
 *   import { beforeEach, expect, it, vi } from "vitest";
 *
 *   import { creerActivite } from "@/server/projet/actions/activites";
 *
 *   vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
 *   vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
 *
 *   beforeEach(viderProjet);
 *
 *   it("…", async () => {
 *     const compte = await responsable("transport");
 *     await seConnecter(compte);
 *     await expect(creerActivite({ … })).resolves.toMatchObject({ ok: true });
 *   });
 *
 * - `viderProjet` ferme aussi la session : un test part toujours déconnecté.
 * - `seConnecter(compte)` remplace la session en cours ; `seDeconnecter()` la ferme. Le
 *   jeton est signé par le vrai code : la garde s'exécute comme en production.
 * - Les comptes ont une adresse unique et le mot de passe `MOT_DE_PASSE_TEST`.
 * - `profilDe(compte)` donne le `Profil` relu en base ; `profil(…)` en fabrique un sans
 *   base, pour les règles pures.
 * - Un test qui remplace `SESSION_SECRET` doit le faire avant `seConnecter`.
 */
import { compteComite, viderBase } from "../helpers/base";

import { randomBytes } from "node:crypto";

import type { Prisma } from "@/generated/prisma/client";
import type { RoleCommission } from "@/server/projet/constantes";
import type { Profil } from "@/server/projet/droits";
import type { CommissionId } from "@/server/projet/referentiel";

export { FICHIER_BASE_TEST, MOT_DE_PASSE_TEST } from "../helpers/base";

// Aucun import statique d'un module qui lit la base ou la session.
const base = async () => (await import("@/server/db")).db;

process.env.SESSION_SECRET = randomBytes(32).toString("hex");

// --- Session ---

const cookiesSimules = new Map<string, string>();

/** Remplace `next/headers` : voir l'en-tête du fichier. */
export const enTetesSimules = {
  cookies: async () => ({
    get: (name: string) => {
      const value = cookiesSimules.get(name);
      return value === undefined ? undefined : { name, value };
    },
    set: (name: string, value: string, options: { maxAge?: number } = {}) => {
      if (options.maxAge === 0) cookiesSimules.delete(name);
      else cookiesSimules.set(name, value);
    },
  }),
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.60" }),
};

export function seDeconnecter(): void {
  cookiesSimules.clear();
}

/** Ouvre une vraie session pour ce compte, sans passer par le mot de passe. */
export async function seConnecter(compte: { id: string }): Promise<void> {
  const { ouvrirSession } = await import("@/server/auth/session");
  const { id, versionSession } = await (
    await base()
  ).compteComite.findUniqueOrThrow({ where: { id: compte.id } });
  seDeconnecter();
  await ouvrirSession({ id, versionSession });
  if (cookiesSimules.size === 0) {
    throw new Error("next/headers n'est pas simulé : recopiez l'en-tête de helpers.ts.");
  }
}

// --- Base ---

/** Vide les tables du module, puis toutes les autres, et ferme la session. */
export async function viderProjet(): Promise<void> {
  seDeconnecter();
  const db = await base();
  // Les enfants d'abord : la plupart des liens sont en Restrict.
  await db.$transaction([
    db.envoiRappel.deleteMany(),
    db.notification.deleteMany(),
    db.pieceJointe.deleteMany(),
    db.approbationDepense.deleteMany(),
    db.reglageBudget.deleteMany(),
    db.depense.deleteMany(),
    db.ligneBudget.deleteMany(),
    db.compteRendu.deleteMany(),
    db.commentaireActivite.deleteMany(),
    db.historiqueActivite.deleteMany(),
    db.activite.deleteMany(),
    db.jalon.deleteMany(),
    db.appartenanceCommission.deleteMany(),
  ]);
  await viderBase();
}

// --- Comptes ---

let numero = 0;

interface OptionsCompte {
  email?: string;
  nom?: string;
  role?: "ADMINISTRATEUR" | "MEMBRE";
  actif?: boolean;
  tresorerie?: boolean;
  rappelsCourriel?: boolean;
  appartenances?: { commission: CommissionId; role?: RoleCommission }[];
}

/** Compte fictif avec ses appartenances et son habilitation. */
export async function compte({
  tresorerie = false,
  rappelsCourriel = true,
  appartenances = [],
  ...identite
}: OptionsCompte = {}) {
  numero += 1;
  const { id } = await compteComite({
    email: `compte-${numero}@example.test`,
    nom: `Compte Fictif ${numero}`,
    ...identite,
  });
  return (await base()).compteComite.update({
    where: { id },
    data: { tresorerie, rappelsCourriel, appartenances: { create: appartenances } },
  });
}

export const administrateur = (surcharges: OptionsCompte = {}) =>
  compte({ nom: "Admin Fictif", role: "ADMINISTRATEUR", ...surcharges });

/** Compte MEMBRE habilité « trésorerie », sans commission. */
export const tresorier = (surcharges: OptionsCompte = {}) =>
  compte({ nom: "Trésorier Fictif", tresorerie: true, ...surcharges });

export const responsable = (commission: CommissionId, surcharges: OptionsCompte = {}) =>
  compte({
    nom: "Responsable Fictif",
    appartenances: [{ commission, role: "RESPONSABLE" }],
    ...surcharges,
  });

export const membre = (commission: CommissionId, surcharges: OptionsCompte = {}) =>
  compte({
    nom: "Membre Fictif",
    appartenances: [{ commission, role: "MEMBRE" }],
    ...surcharges,
  });

export const sansCommission = (surcharges: OptionsCompte = {}) =>
  compte({ nom: "Sans Commission Fictif", ...surcharges });

export async function profilDe({ id }: { id: string }): Promise<Profil> {
  const { chargerProfil } = await import("@/server/projet/profil");
  const trouve = await chargerProfil(id);
  if (!trouve) throw new Error("Compte de test introuvable.");
  return trouve;
}

/** Profil sans base, pour les règles pures : actif, MEMBRE, sans commission ni trésorerie. */
export function profil(surcharges: Partial<Profil> = {}): Profil {
  return {
    id: "compte-fictif",
    nom: "Compte Fictif",
    role: "MEMBRE",
    actif: true,
    tresorerie: false,
    appartenances: [],
    ...surcharges,
  };
}

// --- Objets : écrits directement en base, sans passer par les services ni les droits ---

type Donnees<T> = Omit<Partial<T>, "auteurId"> & { auteurId: string };

/** `participants` et `etiquettes` : listes simples. Sans surcharge : « à faire », sans date. */
export async function activite({
  participants = [],
  etiquettes = [],
  ...surcharges
}: Donnees<Prisma.ActiviteUncheckedCreateWithoutParticipantsInput> & {
  participants?: string[];
  etiquettes?: Prisma.EtiquetteActiviteUncheckedCreateWithoutActiviteInput[];
}) {
  return (await base()).activite.create({
    data: {
      titre: "Activité fictive",
      commission: "transport",
      ...surcharges,
      participants: { create: participants.map((compteId) => ({ compteId })) },
      etiquettes: { create: etiquettes },
    },
    include: { participants: true, etiquettes: true },
  });
}

/** Jalon transversal sans date par défaut. */
export async function jalon(surcharges: Partial<Prisma.JalonUncheckedCreateInput> = {}) {
  const sansDate = surcharges.precision === undefined || surcharges.precision === "SANS_DATE";
  return (await base()).jalon.create({
    data: {
      titre: "Jalon fictif",
      precision: "SANS_DATE",
      ...(sansDate && { periode: "Période fictive" }),
      ...surcharges,
    },
  });
}

export async function commentaire(
  surcharges: Donnees<Prisma.CommentaireActiviteUncheckedCreateInput> & { activiteId: string },
) {
  return (await base()).commentaireActivite.create({
    data: { texte: "Commentaire fictif.", ...surcharges },
  });
}

/** Plénière en brouillon par défaut. */
export async function compteRendu(surcharges: Donnees<Prisma.CompteRenduUncheckedCreateInput>) {
  return (await base()).compteRendu.create({
    data: { titre: "Réunion fictive", date: "2027-03-10", ...surcharges },
  });
}

/** Libellé unique : (commission, libellé) l'est en base. */
export async function ligneBudget(surcharges: Donnees<Prisma.LigneBudgetUncheckedCreateInput>) {
  numero += 1;
  return (await base()).ligneBudget.create({
    data: {
      commission: "transport",
      libelle: `Ligne fictive ${numero}`,
      montantPrevuFcfa: 1000,
      ...surcharges,
    },
  });
}

/** ENGAGEE et non validée par défaut. */
export async function depense(
  surcharges: Partial<Prisma.DepenseUncheckedCreateInput> & {
    ligneId: string;
    saisieParId: string;
  },
) {
  return (await base()).depense.create({
    data: {
      libelle: "Dépense fictive",
      montantFcfa: 100,
      date: "2027-03-15",
      ...surcharges,
    },
  });
}

/** Enregistrement seul : aucun fichier n'est écrit. Donner exactement un parent. */
export async function pieceJointe(surcharges: Donnees<Prisma.PieceJointeUncheckedCreateInput>) {
  return (await base()).pieceJointe.create({
    data: {
      nomStockage: randomBytes(16).toString("hex"),
      nomOrigine: "document-fictif.pdf",
      typeMime: "application/pdf",
      tailleOctets: 1024,
      ...surcharges,
    },
  });
}
