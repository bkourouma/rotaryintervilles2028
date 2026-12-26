/**
 * Base SQLite de test isolée, une par fichier de test.
 *
 * Usage : importer ce module EN PREMIER, avant tout module qui charge
 * `@/server/db` (les imports ESM sont évalués dans l'ordre) :
 *
 *   import { participant, dossier, club, viderBase } from "./helpers/base";
 *   import { db } from "@/server/db";
 *
 *   beforeEach(viderBase);
 *
 * À l'import : `process.env.DATABASE_URL` désigne un fichier neuf d'un dossier
 * temporaire, sur lequel toutes les migrations sont appliquées. Le dossier est
 * supprimé après les tests du fichier. N'importez jamais `@/server/db` de façon
 * statique ici.
 *
 * Fabriques : `participant(surcharges)`, `dossier(surcharges)` et
 * `club(surcharges)` renvoient des données d'ENTRÉE des schémas de validation
 * (fictives) ; elles n'écrivent rien en base.
 *
 * `compteComite(surcharges)` enregistre, lui, un compte du comité dont le mot de
 * passe est `MOT_DE_PASSE_TEST`, tiré au hasard à chaque exécution.
 */
import { randomBytes } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { afterAll } from "vitest";

const dossierMigrations = fileURLToPath(
  new URL("../../../prisma/migrations", import.meta.url),
);

export const DOSSIER_BASE_TEST = mkdtempSync(join(tmpdir(), "daloa-test-"));
export const FICHIER_BASE_TEST = join(DOSSIER_BASE_TEST, "test.db");

const base = new DatabaseSync(FICHIER_BASE_TEST);
const migrations = readdirSync(dossierMigrations, { withFileTypes: true })
  .filter((entree) => entree.isDirectory())
  .map((entree) => entree.name)
  .sort();
for (const migration of migrations) {
  base.exec(readFileSync(join(dossierMigrations, migration, "migration.sql"), "utf8"));
}
base.close();

process.env.DATABASE_URL = `file:${FICHIER_BASE_TEST.replaceAll("\\", "/")}`;
// Écarte un client Prisma créé auparavant dans le même processus.
delete (globalThis as { prisma?: unknown }).prisma;

afterAll(async () => {
  const { db } = await import("@/server/db");
  await db.$disconnect();
  // Sous Windows, le fichier SQLite reste verrouillé quelques instants après la
  // déconnexion : rmSync réessaie. Si la suppression échoue encore, on le signale
  // sans faire échouer les tests.
  try {
    rmSync(DOSSIER_BASE_TEST, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  } catch (erreur) {
    console.warn(
      `Dossier de base de test non supprimé : ${DOSSIER_BASE_TEST}\n${
        erreur instanceof Error ? erreur.message : String(erreur)
      }`,
    );
  }
});

export async function viderBase(): Promise<void> {
  const { db } = await import("@/server/db");
  await db.$transaction([
    db.paiement.deleteMany(),
    db.participant.deleteMany(),
    db.dossierInscription.deleteMany(),
    db.inscriptionClub.deleteMany(),
    db.journalAudit.deleteMany(),
    db.tentativeConnexion.deleteMany(),
    db.contactMessage.deleteMany(),
    db.partnerRequest.deleteMany(),
    db.compteComite.deleteMany(),
  ]);
}

export const MOT_DE_PASSE_TEST = `essai-é-${randomBytes(12).toString("hex")}`;
let secretTest: Promise<{ empreinteMotDePasse: string; sel: string }> | undefined;

export async function compteComite(
  surcharges: {
    email?: string;
    nom?: string;
    role?: "ADMINISTRATEUR" | "MEMBRE";
    actif?: boolean;
  } = {},
) {
  const { db } = await import("@/server/db");
  const { hacherMotDePasse } = await import("@/server/auth/motDePasse");
  // Calcul coûteux, fait une fois par fichier de test.
  secretTest ??= hacherMotDePasse(MOT_DE_PASSE_TEST);
  return db.compteComite.create({
    data: {
      email: "membre@example.test",
      nom: "Compte Fictif",
      ...(await secretTest),
      ...surcharges,
    },
  });
}

export function participant(surcharges: Record<string, unknown> = {}) {
  return {
    nom: "Essai",
    prenoms: "Participant Fictif",
    email: "participant@example.test",
    telephone: "0700000001",
    qualite: "ROTARIEN" as const,
    club: "Club Fictif",
    formule: "PACK_GALA" as const,
    tailleTshirt: "L" as const,
    jourArrivee: "VENDREDI" as const,
    modeTransport: "CAR_DE_CLUB" as const,
    hebergement: "NON_DECIDE" as const,
    besoinNavette: false,
    sortieAgroforesterie: false,
    apresMidiBogats: false,
    ...surcharges,
  };
}

export function dossier(surcharges: Record<string, unknown> = {}) {
  return {
    type: "INDIVIDUELLE" as const,
    payeur: {
      nom: "Essai",
      prenoms: "Payeur Fictif",
      email: "payeur@example.test",
      telephone: "0700000002",
    },
    participants: [participant()],
    ...surcharges,
  };
}

export function club(surcharges: Record<string, unknown> = {}) {
  return {
    nomClub: "Club Fictif",
    ville: "Ville Fictive",
    contact: {
      nom: "Essai",
      prenoms: "Contact Fictif",
      fonction: "Secrétaire",
      email: "contact@example.test",
      telephone: "0700000003",
    },
    ...surcharges,
  };
}
