/**
 * Socle des tests de la bibliothèque de documents. À importer EN PREMIER. Il s'appuie sur
 * `../projet/helpers` (base isolée, comptes fictifs, session simulée), dont il réexporte
 * tout : un test n'importe que ce fichier.
 *
 * En-tête à recopier dans chaque fichier de test qui appelle une action ou une route :
 *
 *   import { document, membre, seConnecter, viderDocuments } from "./helpers";
 *
 *   vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
 *   vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
 *
 *   beforeEach(viderDocuments);
 *
 * Les fabriques écrivent en base sans passer par les services ni les droits, et
 * n'enregistrent AUCUN fichier sur le disque. Pour un vrai fichier, passer par la couche
 * `src/server/projet/stockage` avec `STORAGE_DIR` dans un dossier temporaire.
 */
import { viderProjet } from "../projet/helpers";

import { randomBytes } from "node:crypto";

import type { Prisma } from "@/generated/prisma/client";

export * from "../projet/helpers";

const base = async () => (await import("@/server/db")).db;

/** Vide les tables des documents, puis celles du projet et toutes les autres. */
export async function viderDocuments(): Promise<void> {
  const db = await base();
  await db.$transaction([
    db.journalDocument.deleteMany(),
    db.versionDocument.deleteMany(),
    db.fichierDocument.deleteMany(),
    // Liens, étiquettes et accès suivent leur document.
    db.document.deleteMany(),
    // SQLite vérifierait Restrict ligne à ligne : on détache d'abord les sous-dossiers.
    db.dossierDocument.updateMany({ data: { parentId: null } }),
    db.dossierDocument.deleteMany(),
  ]);
  await viderProjet();
}

type Donnees<T> = Omit<Partial<T>, "auteurId"> & { auteurId: string };

/** Dossier à la racine de l'espace commun par défaut. */
export async function dossierDocument(
  surcharges: Donnees<Prisma.DossierDocumentUncheckedCreateInput>,
) {
  return (await base()).dossierDocument.create({
    data: { nom: "Dossier fictif", ...surcharges },
  });
}

/** Contenu du fichier d'une version : `empreinte` et `nomStockage` sont tirés au hasard. */
export async function fichierDocument(
  surcharges: Partial<Prisma.FichierDocumentUncheckedCreateInput> = {},
) {
  return (await base()).fichierDocument.create({
    data: {
      nomStockage: randomBytes(16).toString("hex"),
      nomOrigine: "document-fictif.pdf",
      typeMime: "application/pdf",
      tailleOctets: 1024,
      empreinte: randomBytes(32).toString("hex"),
      ...surcharges,
    },
  });
}

/** Ajoute une version, numérotée à la suite ; `fichierId` pour reprendre un fichier existant. */
export async function versionDocument({
  documentId,
  auteurId,
  fichierId,
  ...surcharges
}: Donnees<Prisma.VersionDocumentUncheckedCreateInput> & { documentId: string }) {
  const db = await base();
  const numero = (await db.versionDocument.count({ where: { documentId } })) + 1;
  return db.versionDocument.create({
    data: {
      numero,
      ...surcharges,
      documentId,
      auteurId,
      fichierId: fichierId ?? (await fichierDocument()).id,
    },
    include: { fichier: true },
  });
}

/**
 * Brouillon à la racine d'un espace, avec une version. Par défaut : espace commun, visible
 * de tout le comité ; dans une commission, visible de ses membres. `acces` et `etiquettes`
 * sont des listes simples ; `fichier` précise le fichier de la première version.
 */
export async function document({
  acces = [],
  etiquettes = [],
  fichier,
  ...surcharges
}: Donnees<Prisma.DocumentUncheckedCreateWithoutAccesInput> & {
  acces?: string[];
  etiquettes?: Prisma.EtiquetteDocumentUncheckedCreateWithoutDocumentInput[];
  fichier?: Partial<Prisma.FichierDocumentUncheckedCreateInput>;
}) {
  const db = await base();
  const { id } = await db.document.create({
    data: {
      titre: "Document fictif",
      visibilite: surcharges.commission ? "COMMISSION" : "COMITE",
      ...surcharges,
      acces: { create: acces.map((compteId) => ({ compteId })) },
      etiquettes: { create: etiquettes },
    },
  });
  await versionDocument({
    documentId: id,
    auteurId: surcharges.auteurId,
    fichierId: (await fichierDocument(fichier)).id,
  });
  return db.document.findUniqueOrThrow({
    where: { id },
    include: {
      acces: true,
      etiquettes: true,
      versions: { orderBy: { numero: "desc" }, include: { fichier: true } },
    },
  });
}

/** Donner exactement une cible : `activiteId`, `compteRenduId` ou `depenseId`. */
export async function lienDocument(
  surcharges: Donnees<Prisma.LienDocumentUncheckedCreateInput> & { documentId: string },
) {
  return (await base()).lienDocument.create({ data: surcharges });
}
