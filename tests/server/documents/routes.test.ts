import {
  administrateur,
  document,
  dossierDocument,
  membre,
  responsable,
  seConnecter,
  seDeconnecter,
  sansCommission,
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

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

let stockage: string;

beforeEach(async () => {
  await viderDocuments();
  stockage = await ouvrirStockage();
});
afterEach(() => fermerStockage(stockage));

const journal = (documentId: string) =>
  db.journalDocument.findMany({ where: { documentId }, orderBy: { createdAt: "asc" } });

describe("dépôt", () => {
  it("crée un brouillon, sa version 1, le fichier et le journal", async () => {
    const auteur = await membre("transport");
    await seConnecter(auteur);
    const { statut, corps } = await deposer({
      champs: { espace: "transport", etiquettes: ["Budget", "budget"], note: "Premier jet" },
    });

    expect(statut).toBe(201);
    const cree = await db.document.findUniqueOrThrow({
      where: { id: corps.id },
      include: { etiquettes: true, versions: { include: { fichier: true } } },
    });
    expect(cree).toMatchObject({
      statut: "BROUILLON",
      visibilite: "COMMISSION",
      auteurId: auteur.id,
    });
    expect(cree.etiquettes).toHaveLength(1);
    expect(cree.versions[0]).toMatchObject({ numero: 1, note: "Premier jet" });
    expect(cree.versions[0].fichier.empreinte).toMatch(/^[0-9a-f]{64}$/);
    expect(await fichiersSurDisque()).toEqual([cree.versions[0].fichier.nomStockage]);
    expect(await journal(corps.id)).toMatchObject([{ evenement: "DEPOT", acteurId: auteur.id }]);
  });

  it("refuse sans session ou d'une autre origine, sans rien écrire", async () => {
    await expect(deposer()).resolves.toMatchObject({ statut: 401 });
    await seConnecter(await sansCommission());
    await expect(deposer({ origine: "ailleurs.example.test" })).resolves.toMatchObject({
      statut: 403,
    });
    expect(await fichiersSurDisque()).toEqual([]);
  });

  it("vérifie les droits avant d'écrire sur le disque", async () => {
    const auteur = await membre("transport");
    await seConnecter(auteur);
    // Espace d'une autre commission.
    await expect(deposer({ champs: { espace: "protocole" } })).resolves.toMatchObject({
      statut: 403,
    });
    // Visibilité autre que celle par défaut : réservée.
    await expect(
      deposer({ champs: { espace: "transport", visibilite: "COMITE" } }),
    ).resolves.toMatchObject({ statut: 403 });
    // Dossier d'un autre espace.
    const ailleurs = await dossierDocument({ commission: "protocole", auteurId: auteur.id });
    await expect(
      deposer({ champs: { espace: "transport", dossierId: ailleurs.id } }),
    ).resolves.toMatchObject({ statut: 400 });
    expect(await fichiersSurDisque()).toEqual([]);
    expect(await db.document.count()).toBe(0);
  });

  it("laisse un responsable désigner des personnes, pas un compte inactif", async () => {
    const chef = await responsable("transport");
    const invite = await sansCommission();
    const parti = await sansCommission({ actif: false });
    await seConnecter(chef);
    const champs = { espace: "transport", visibilite: "RESTREINT" };

    await expect(deposer({ champs: { ...champs, acces: [parti.id] } })).resolves.toMatchObject({
      statut: 400,
    });
    expect(await fichiersSurDisque()).toEqual([]);
    const { corps } = await deposer({ champs: { ...champs, acces: [invite.id] } });
    expect(await db.accesDocument.findMany()).toMatchObject([
      { documentId: corps.id, compteId: invite.id },
    ]);
  });

  it.each([
    ["type non admis", { nom: "page.html", contenu: "<p>bonjour</p>" }, 400],
    ["contenu trompeur", { nom: "faux.pdf", contenu: "ceci n'est pas un PDF" }, 400],
    ["fichier vide", { contenu: "" }, 400],
    ["plus de 25 Mo", { contenu: new Uint8Array(25 * 1024 * 1024 + 1) }, 413],
  ])("refuse : %s", async (_, envoi, attendu) => {
    await seConnecter(await sansCommission());
    const { statut, corps } = await deposer(envoi);
    expect(statut).toBe(attendu);
    expect(corps.erreurs.fichier).toHaveLength(1);
    expect(await fichiersSurDisque()).toEqual([]);
    expect(await db.document.count()).toBe(0);
    expect(await db.fichierDocument.count()).toBe(0);
  });
});

describe("téléchargement", () => {
  async function restreint() {
    const chef = await responsable("transport");
    const invite = await sansCommission();
    await seConnecter(chef);
    const { corps } = await deposer({
      champs: { espace: "transport", visibilite: "RESTREINT", acces: [invite.id] },
    });
    return { id: corps.id as string, chef, invite };
  }

  it("401 sans session", async () => {
    const { id } = await restreint();
    seDeconnecter();
    expect((await telecharger(id)).status).toBe(401);
  });

  it("404 identique pour un compte non habilité, un document et une version absents", async () => {
    const { id } = await restreint();
    const absent = await (await telecharger("inexistant")).text();
    expect((await telecharger(id, 7)).status).toBe(404);
    expect((await telecharger(id, "abc")).status).toBe(404);

    // Membre de la commission, mais non désigné ; puis compte sans commission.
    for (const autre of [await membre("transport"), await sansCommission()]) {
      await seConnecter(autre);
      const reponse = await telecharger(id);
      expect(reponse.status).toBe(404);
      expect(await reponse.text()).toBe(absent);
    }
    expect((await journal(id)).map((e) => e.evenement)).toEqual(["DEPOT"]);
  });

  it("sert la pièce jointe à une personne désignée, sans cache, et la journalise", async () => {
    const { id, invite } = await restreint();
    await seConnecter(invite);
    const reponse = await telecharger(id);
    expect(reponse.status).toBe(200);
    expect(reponse.headers.get("content-disposition")).toContain("attachment");
    expect(reponse.headers.get("x-content-type-options")).toBe("nosniff");
    expect(reponse.headers.get("cache-control")).toBe("private, no-store");
    expect(await reponse.text()).toBe(contenuPdf());
    expect((await journal(id)).at(-1)).toMatchObject({
      evenement: "TELECHARGEMENT",
      acteurId: invite.id,
    });
  });

  it("coupe l'accès d'un compte désactivé", async () => {
    const { id, invite } = await restreint();
    await seConnecter(invite);
    await db.compteComite.update({ where: { id: invite.id }, data: { actif: false } });
    expect((await telecharger(id)).status).toBe(401);
  });
});

describe("nouvelle version par la route", () => {
  it("garde les anciennes téléchargeables", async () => {
    await seConnecter(await administrateur());
    const { corps } = await deposer({ contenu: contenuPdf("un") });
    const suite = await envoyerVersion(corps.id, {
      contenu: contenuPdf("deux"),
      champs: { note: "Corrigé" },
    });

    expect(suite).toMatchObject({ statut: 201, corps: { numero: 2 } });
    expect(await (await telecharger(corps.id)).text()).toBe(contenuPdf("deux"));
    expect(await (await telecharger(corps.id, 1)).text()).toBe(contenuPdf("un"));
    expect(await fichiersSurDisque()).toHaveLength(2);
    expect((await journal(corps.id)).map((e) => e.evenement)).toContain("NOUVELLE_VERSION");
  });

  it("404 si le document est invisible, 403 s'il n'est pas modifiable", async () => {
    const chef = await responsable("transport");
    const cache = await document({ auteurId: chef.id, commission: "transport" });
    const valide = await document({ auteurId: chef.id, statut: "VALIDE" });
    await seConnecter(await sansCommission());

    await expect(envoyerVersion(cache.id)).resolves.toMatchObject({ statut: 404 });
    await expect(envoyerVersion(valide.id)).resolves.toMatchObject({ statut: 403 });
    expect(await fichiersSurDisque()).toEqual([]);
  });
});
