// Comptes et documents d'essai de la bibliothèque, créés par les services du moteur.
//   npx tsx tests/admin/documents/peupler.ts <fichier des identifiants, hors du dépôt>
// Tout est fictif. Seules les données des comptes `doc-…@example.test` sont effacées puis
// recréées ; le reste de la base et le journal d'audit restent intacts.
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { hacherMotDePasse } from "@/server/auth/motDePasse";
import { creerCompte } from "@/server/comptes";
import { db } from "@/server/db";
import { deposerDocument } from "@/server/documents/services/depot";
import { creerDossier } from "@/server/documents/services/dossiers";
import { depotDocumentSchema } from "@/server/documents/validation/documents";
import { chargerProfil } from "@/server/projet/profil";

const COMMISSION_A = "gouvernance-conformite";
const COMMISSION_B = "administration-secretariat";

const COMPTES = [
  { cle: "admin1", nom: "Fictif Admin Un", role: "ADMINISTRATEUR" },
  { cle: "admin2", nom: "Fictif Admin Deux", role: "ADMINISTRATEUR" },
  { cle: "tresorier", nom: "Fictif Trésorier", role: "MEMBRE", tresorerie: true },
  { cle: "responsable", nom: "Fictif Responsable", role: "MEMBRE", dans: [COMMISSION_A, "RESPONSABLE"] },
  { cle: "membre", nom: "Fictif Membre Autre", role: "MEMBRE", dans: [COMMISSION_B, "MEMBRE"] },
] as const;

/** PDF minimal d'une page, qui passe le contrôle de signature. */
const pdf = (texte: string) => new TextEncoder().encode(`%PDF-1.4\n% ${texte}\n%%EOF\n`);

async function main() {
  const sortie = process.argv[2];
  if (!sortie || resolve(sortie).startsWith(process.cwd())) {
    throw new Error("Indiquez un fichier des identifiants, hors du dépôt.");
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusé : NODE_ENV vaut « production ».");
  }
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL n'est pas renseignée.");

  const identifiants: Record<string, { email: string; motDePasse: string; id: string }> = {};
  for (const compte of COMPTES) {
    const email = `doc-${compte.cle}@example.test`;
    const motDePasse = `Essai-${randomBytes(12).toString("base64url")}`;
    const existant = await db.compteComite.findUnique({ where: { email }, select: { id: true } });
    const id =
      existant?.id ??
      (await creerCompte({ email, nom: compte.nom, role: compte.role, motDePasse }, "essai")).id;
    await db.compteComite.update({
      where: { id },
      data: {
        ...(await hacherMotDePasse(motDePasse)),
        nom: compte.nom,
        role: compte.role,
        actif: true,
        tresorerie: "tresorerie" in compte,
      },
    });
    await db.appartenanceCommission.deleteMany({ where: { compteId: id } });
    if ("dans" in compte) {
      const [commission, role] = compte.dans;
      await db.appartenanceCommission.create({ data: { compteId: id, commission, role } });
    }
    identifiants[compte.cle] = { email, motDePasse, id };
  }

  // Ménage des seules données de ces comptes. Les fichiers restent sur le disque.
  const miens = Object.values(identifiants).map((c) => c.id);
  const documents = await db.document.findMany({
    where: { auteurId: { in: miens } },
    select: { id: true, versions: { select: { fichierId: true } } },
  });
  const ids = documents.map((d) => d.id);
  await db.lienDocument.deleteMany({ where: { documentId: { in: ids } } });
  await db.versionDocument.deleteMany({ where: { documentId: { in: ids } } });
  await db.document.deleteMany({ where: { id: { in: ids } } });
  await db.fichierDocument.deleteMany({
    where: { id: { in: documents.flatMap((d) => d.versions.map((v) => v.fichierId)) } },
  });
  for (;;) {
    const { count } = await db.dossierDocument.deleteMany({
      where: { auteurId: { in: miens }, sousDossiers: { none: {} } },
    });
    if (count === 0) break;
  }

  const profil = async (cle: string) => (await chargerProfil(identifiants[cle].id))!;
  const responsable = await profil("responsable");
  const admin = await profil("admin1");
  const { id: dossierId } = await creerDossier(
    { nom: "Fictif Dossier Secret A", espace: COMMISSION_A, parentId: undefined },
    responsable,
  );

  const deposer = async (
    qui: typeof admin,
    titre: string,
    champs: Record<string, unknown>,
    note?: string,
  ) =>
    (
      await deposerDocument(
        qui,
        depotDocumentSchema.parse({ titre, etiquettes: [], acces: [], note, ...champs }),
        { nom: `${titre.toLowerCase().replaceAll(" ", "-")}.pdf`, contenu: pdf(titre) },
      )
    ).id;

  const commission = await deposer(responsable, "Fictif Secret Commission", {
    espace: COMMISSION_A,
    dossierId,
    description: "Note de travail fictive de la commission.",
  });
  const restreint = await deposer(admin, "Fictif Secret Restreint", {
    espace: "commun",
    visibilite: "RESTREINT",
    acces: [identifiants.tresorier.id],
  });
  const restreintCommission = await deposer(admin, "Fictif Secret Restreint Commission", {
    espace: COMMISSION_A,
    visibilite: "RESTREINT",
  });
  const comite = await deposer(admin, "Fictif Guide du comité", {
    espace: "commun",
    description: "Document fictif ouvert à tout le comité.",
  });
  await deposer(
    admin,
    "Fictif Compte rendu préparatoire au titre volontairement très long pour éprouver la mise en page sur un petit téléphone",
    { espace: "commun" },
  );

  writeFileSync(
    sortie,
    JSON.stringify(
      {
        comptes: identifiants,
        commissionA: COMMISSION_A,
        commissionB: COMMISSION_B,
        dossierId,
        documents: { commission, restreint, restreintCommission, comite },
      },
      null,
      2,
    ),
  );
  console.log("Comptes doc- et documents d'essai prêts.");
}

try {
  await main();
} catch (erreur) {
  console.error(erreur instanceof Error ? erreur.message : erreur);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
