import {
  activite,
  administrateur,
  document,
  membre,
  responsable,
  seConnecter,
  viderDocuments,
} from "./helpers";
import {
  contenuPdf,
  deposer,
  envoyerVersion,
  fermerStockage,
  fichiersSurDisque,
  ouvrirStockage,
  telecharger,
} from "./fichiers";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/server/db";
import {
  changerStatutDocument,
  changerVisibiliteDocument,
  deplacerDocument,
  modifierDocument,
  purgerDocument,
  restaurerDocument,
  restaurerVersion,
  supprimerDocument,
} from "@/server/documents/actions/documents";
import { corbeilleDocuments, detailDocument } from "@/server/documents/actions/lectures";
import { delierDocument, lierDocument } from "@/server/documents/actions/liens";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

let stockage: string;

beforeEach(async () => {
  await viderDocuments();
  stockage = await ouvrirStockage();
});
afterEach(() => fermerStockage(stockage));

const ilYA = (jours: number) => new Date(Date.now() - jours * 86_400_000);

/** Document à deux versions, la première reprise en troisième. */
async function avecVersions() {
  await seConnecter(await administrateur());
  const { corps } = await deposer({ contenu: contenuPdf("un") });
  const id = corps.id as string;
  await envoyerVersion(id, { contenu: contenuPdf("deux") });
  await restaurerVersion({ documentId: id, numero: 1 });
  return id;
}

describe("auteur sorti de la commission", () => {
  it.each([
    ["COMITE", true, 403],
    ["COMMISSION", false, 404],
  ] as const)(
    "brouillon %s : lecture selon la visibilité, aucune écriture (actions et routes)",
    async (visibilite, lisible, statut) => {
      const auteur = await membre("transport");
      await seConnecter(auteur);
      const champs = { espace: "transport" };
      const { corps } = await deposer({ champs });
      const id = corps.id as string;
      const jete = (await deposer({ champs })).corps.id as string;
      await envoyerVersion(id, { contenu: contenuPdf("deux") });
      await db.document.updateMany({ data: { visibilite } });
      await db.document.update({ where: { id: jete }, data: { supprimeLe: new Date() } });
      const cible = await activite({ auteurId: auteur.id, commission: "transport" });
      const lien = { type: "activite", cibleId: cible.id, documentId: id };
      await db.lienDocument.create({
        data: { documentId: id, activiteId: cible.id, auteurId: auteur.id },
      });
      await db.appartenanceCommission.deleteMany({ where: { compteId: auteur.id } });
      const etat = async () => ({
        documents: await db.document.findMany({ orderBy: { id: "asc" } }),
        versions: await db.versionDocument.count(),
        liens: await db.lienDocument.count(),
        fichiers: await fichiersSurDisque(),
      });
      const avant = await etat();

      expect((await telecharger(id)).status).toBe(lisible ? 200 : 404);
      const lu = await detailDocument(id);
      expect(lu.ok).toBe(lisible);
      if (lu.ok) {
        expect(lu.document.droits).toMatchObject({ modifier: false, supprimer: false });
      }
      await expect(corbeilleDocuments()).resolves.toMatchObject({ total: 0 });

      await expect(envoyerVersion(id)).resolves.toMatchObject({ statut });
      await expect(deposer({ champs })).resolves.toMatchObject({ statut: 403 });
      for (const ecriture of [
        () => modifierDocument({ id, titre: "Autre titre" }),
        () => deplacerDocument({ id, espace: "commun", visibilite: "COMITE" }),
        () => changerStatutDocument({ id, statut: "VALIDE" }),
        () => changerVisibiliteDocument({ id, visibilite: "COMITE" }),
        () => restaurerVersion({ documentId: id, numero: 1 }),
        () => supprimerDocument(id),
        () => restaurerDocument(jete),
        () => lierDocument(lien),
        () => delierDocument(lien),
      ]) {
        await expect(ecriture()).resolves.toMatchObject({ ok: false });
      }
      expect(await etat()).toEqual(avant);
    },
    20_000,
  );
});

describe("versions", () => {
  it("restaurer une version en crée une nouvelle, sur le même fichier", async () => {
    const id = await avecVersions();

    expect(await fichiersSurDisque()).toHaveLength(2);
    expect(await (await telecharger(id)).text()).toBe(contenuPdf("un"));
    const lu = await detailDocument(id);
    expect(lu.ok && lu.document.versions.map((v) => [v.numero, v.restaureeDe])).toEqual([
      [3, 1],
      [2, null],
      [1, null],
    ]);
  });

  it("refuse la version courante, une version absente et un membre sur un document validé", async () => {
    const chef = await responsable("transport");
    const doc = await document({ auteurId: chef.id, commission: "transport", statut: "VALIDE" });
    await seConnecter(chef);
    await expect(restaurerVersion({ documentId: doc.id, numero: 1 })).resolves.toMatchObject({
      ok: false,
      erreurs: { numero: expect.any(Array) },
    });
    await expect(restaurerVersion({ documentId: doc.id, numero: 9 })).resolves.toMatchObject({
      ok: false,
    });
    await seConnecter(await membre("transport"));
    await expect(restaurerVersion({ documentId: doc.id, numero: 1 })).resolves.toMatchObject({
      ok: false,
    });
    expect(await db.versionDocument.count()).toBe(1);
  });
});

describe("corbeille et purge", () => {
  it("la mise à la corbeille coupe l'accès et se défait", async () => {
    const id = await avecVersions();
    await expect(supprimerDocument(id)).resolves.toMatchObject({ ok: true });
    expect((await telecharger(id)).status).toBe(404);
    await expect(detailDocument(id)).resolves.toMatchObject({ ok: false });
    await expect(corbeilleDocuments()).resolves.toMatchObject({ ok: true, total: 1 });

    await expect(restaurerDocument(id)).resolves.toMatchObject({ ok: true });
    await expect((await telecharger(id)).text()).resolves.toContain("%PDF");
  });

  it("refuse la restauration après 30 jours et la purge avant", async () => {
    const id = await avecVersions();
    await supprimerDocument(id);
    await expect(purgerDocument(id)).resolves.toMatchObject({ ok: false });
    await db.document.update({ where: { id }, data: { supprimeLe: ilYA(32) } });
    await expect(restaurerDocument(id)).resolves.toMatchObject({ ok: false });
    expect(await fichiersSurDisque()).toHaveLength(2);
  });

  it("la purge, réservée à l'administrateur, supprime les fichiers et garde le journal", async () => {
    const id = await avecVersions();
    const autre = await deposer({ contenu: contenuPdf("autre") });
    await supprimerDocument(id);
    await db.document.update({ where: { id }, data: { supprimeLe: ilYA(32) } });

    await seConnecter(await membre("transport"));
    await expect(purgerDocument(id)).resolves.toMatchObject({ ok: false });
    expect(await fichiersSurDisque()).toHaveLength(3);

    await seConnecter(await administrateur());
    await expect(purgerDocument(id)).resolves.toMatchObject({
      ok: true,
      fichiersEffaces: 2,
      fichiersNonEffaces: 0,
    });
    expect(await fichiersSurDisque()).toHaveLength(1);
    expect(await db.document.findUnique({ where: { id } })).toBeNull();
    expect(await db.fichierDocument.count()).toBe(1);
    await expect((await telecharger(autre.corps.id)).text()).resolves.toContain("%PDF");
    expect(
      await db.journalDocument.count({ where: { documentId: id, evenement: "PURGE" } }),
    ).toBe(1);
  });

  it("un auteur met son brouillon à la corbeille, pas un document validé", async () => {
    const auteur = await membre("transport");
    const brouillon = await document({ auteurId: auteur.id, commission: "transport" });
    const valide = await document({
      auteurId: auteur.id,
      commission: "transport",
      statut: "VALIDE",
    });
    await seConnecter(auteur);
    await expect(supprimerDocument(brouillon.id)).resolves.toMatchObject({ ok: true });
    await expect(supprimerDocument(valide.id)).resolves.toMatchObject({ ok: false });
  });
});
