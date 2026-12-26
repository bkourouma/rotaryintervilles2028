// Comptes et lignes de budget fictifs pour essayer les écrans de dépenses.
//   npx tsx tests/admin/finances/peupler.ts <fichier-des-mots-de-passe> [--vider]
// Le fichier des mots de passe doit être hors du dépôt. Seul repère de `--vider` : les
// adresses `fin-…@example.test` et les lignes qu’ils ont créées ; les comptes restent
// (le journal d’audit les désigne), leur mot de passe est remplacé.
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

import { creerCompte, reinitialiserMotDePasse } from "@/server/comptes";
import { db } from "@/server/db";

const COMPTES = [
  { cle: "admin1", nom: "Admin Fictif Un", role: "ADMINISTRATEUR" },
  { cle: "admin2", nom: "Admin Fictif Deux", role: "ADMINISTRATEUR" },
  { cle: "tresor", nom: "Trésorerie Fictive", role: "MEMBRE", tresorerie: true },
  { cle: "resp", nom: "Responsable Fictif", role: "MEMBRE", commission: "transport", responsable: true },
  { cle: "membre", nom: "Membre Fictif", role: "MEMBRE", commission: "protocole" },
] as const;

const LIGNES = [
  { commission: "transport", libelle: "Essai fin — navettes fictives", montantPrevuFcfa: 5000 },
  { commission: "transport", libelle: "Essai fin — signalétique fictive", montantPrevuFcfa: 1000 },
  { commission: "protocole", libelle: "Essai fin — badges fictifs", montantPrevuFcfa: 2000 },
] as const;

async function principal() {
  const { values, positionals } = parseArgs({
    options: { vider: { type: "boolean", default: false } },
    allowPositionals: true,
  });
  if (process.env.NODE_ENV === "production") throw new Error("Refusé en production.");
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL n’est pas renseignée.");
  const [sortie] = positionals;
  if (!sortie) throw new Error("Donnez le fichier où écrire les mots de passe (hors du dépôt).");

  const mien = { startsWith: "fin-", endsWith: "@example.test" };
  if (values.vider) {
    const depense = { ligne: { auteur: { email: mien } } };
    await db.notification.deleteMany({ where: { depense } });
    await db.approbationDepense.deleteMany({ where: { depense } });
    await db.pieceJointe.deleteMany({ where: { depense } });
    await db.depense.deleteMany({ where: depense });
    await db.ligneBudget.deleteMany({ where: { auteur: { email: mien } } });
  }

  const secrets: Record<string, { email: string; motDePasse: string }> = {};
  const ids: Record<string, string> = {};
  for (const compte of COMPTES) {
    const email = `fin-${compte.cle}@example.test`;
    const motDePasse = randomBytes(18).toString("base64url");
    const existant = await db.compteComite.findUnique({ where: { email }, select: { id: true } });
    if (existant) await reinitialiserMotDePasse(existant.id, motDePasse, "essai");
    const id =
      existant?.id ??
      (await creerCompte({ email, nom: compte.nom, role: compte.role, motDePasse }, "essai")).id;
    await db.compteComite.update({
      where: { id },
      data: { actif: true, role: compte.role, tresorerie: "tresorerie" in compte },
    });
    if ("commission" in compte) {
      const role = "responsable" in compte ? "RESPONSABLE" : "MEMBRE";
      await db.appartenanceCommission.upsert({
        where: { compteId_commission: { compteId: id, commission: compte.commission } },
        create: { compteId: id, commission: compte.commission, role },
        update: { role },
      });
    }
    ids[compte.cle] = id;
    secrets[compte.cle] = { email, motDePasse };
  }

  for (const ligne of LIGNES) {
    await db.ligneBudget.upsert({
      where: { commission_libelle: { commission: ligne.commission, libelle: ligne.libelle } },
      create: { ...ligne, auteurId: ids.admin1 },
      update: { montantPrevuFcfa: ligne.montantPrevuFcfa },
    });
  }

  writeFileSync(sortie, JSON.stringify(secrets, null, 2), { mode: 0o600 });
  console.log(`${COMPTES.length} comptes et ${LIGNES.length} lignes fictives prêts.`);
}

try {
  await principal();
} catch (erreur) {
  console.error(erreur instanceof Error ? erreur.message : erreur);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
