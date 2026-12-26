import {
  administrateur,
  document,
  dossierDocument,
  membre,
  responsable,
  sansCommission,
  seConnecter,
  viderDocuments,
} from "./helpers";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/server/db";
import * as audit from "@/server/journal";
import {
  changerStatutDocument,
  changerVisibiliteDocument,
  deplacerDocument,
  modifierDocument,
} from "@/server/documents/actions/documents";
import {
  creerDossier,
  deplacerDossier,
  renommerDossier,
  supprimerDossier,
} from "@/server/documents/actions/dossiers";
import {
  comptesNommables,
  detailDocument,
  journalDocument,
  journalGeneralDocuments,
  rechercherDocuments,
} from "@/server/documents/actions/lectures";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(viderDocuments);

const refus = { ok: false };
const reussite = { ok: true };

describe("sans session", () => {
  it("refuse tout", async () => {
    await expect(rechercherDocuments({})).resolves.toMatchObject(refus);
    await expect(creerDossier({ nom: "X", espace: "commun" })).resolves.toMatchObject(refus);
    expect(await db.dossierDocument.count()).toBe(0);
  });
});

describe("dossiers", () => {
  it("journalise chaque changement réel, et lui seul", async () => {
    const chef = await responsable("transport");
    await seConnecter(chef);
    const traces = () =>
      db.journalAudit.findMany({
        where: { action: { startsWith: "DOSSIER_DOCUMENT_" } },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { acteur: true, action: true, cible: true, details: true },
      });
    const haut = await dossierDocument({ auteurId: chef.id, commission: "transport" });
    const cree = await creerDossier({ nom: "Étapes", espace: "transport" });
    const id = cree.ok ? cree.id : "";

    // Refus, nom inchangé, rangement inchangé : aucune trace de plus.
    await creerDossier({ nom: "etapes", espace: "transport" });
    await renommerDossier({ id, nom: "Étapes" });
    await deplacerDossier({ id, espace: "transport" });
    expect(await traces()).toHaveLength(1);

    await renommerDossier({ id, nom: "Parcours" });
    await deplacerDossier({ id, espace: "transport", parentId: haut.id });
    await deplacerDossier({ id, espace: "commun" });
    await supprimerDossier(id);

    const trace = (action: string, details: string) => ({
      acteur: chef.id,
      action: `DOSSIER_DOCUMENT_${action}`,
      cible: id,
      details,
    });
    expect(await traces()).toEqual([
      trace("CREE", "Espace transport\u00A0; nom «\u00A0Étapes\u00A0»"),
      trace("RENOMME", "Espace transport\u00A0; nom «\u00A0Étapes\u00A0» → «\u00A0Parcours\u00A0»"),
      trace("DEPLACE", `Espace transport → transport\u00A0; dossier parent racine → ${haut.id}`),
      trace("DEPLACE", `Espace transport → commun\u00A0; dossier parent ${haut.id} → racine`),
      trace("SUPPRIME", "Espace commun\u00A0; nom «\u00A0Parcours\u00A0»"),
    ]);
  });

  it("annule l'opération si la journalisation échoue", async () => {
    const chef = await responsable("transport");
    await seConnecter(chef);
    const ici = { auteurId: chef.id, commission: "transport" };
    const haut = await dossierDocument({ ...ici, nom: "Haut" });
    const bas = await dossierDocument({ ...ici, nom: "Bas" });
    const contenu = await document({ ...ici, dossierId: bas.id, supprimeLe: new Date() });
    const etat = async () => ({
      dossiers: await db.dossierDocument.findMany({ orderBy: { id: "asc" } }),
      documents: await db.document.findMany(),
      journal: await db.journalDocument.count(),
    });
    const avant = await etat();
    const console_ = vi.spyOn(console, "error").mockImplementation(() => {});
    const panne = vi.spyOn(audit, "journaliser").mockRejectedValue(new Error("panne"));
    try {
      for (const operation of [
        () => creerDossier({ nom: "Neuf", espace: "transport" }),
        () => renommerDossier({ id: bas.id, nom: "Autre" }),
        () => deplacerDossier({ id: bas.id, espace: "transport", parentId: haut.id }),
        // Vers un autre espace : le contenu et son journal reviennent aussi.
        () => deplacerDossier({ id: haut.id, espace: "commun" }),
        () => deplacerDossier({ id: bas.id, espace: "commun" }),
        // Vide hors corbeille : supprimable.
        () => supprimerDossier(bas.id),
      ]) {
        panne.mockClear();
        await db.document.update({
          where: { id: contenu.id },
          data: { visibilite: "COMITE" },
        });
        const pret = await etat();
        await expect(operation()).resolves.toMatchObject(refus);
        expect(panne).toHaveBeenCalledOnce();
        expect(await etat()).toEqual(pret);
      }
    } finally {
      panne.mockRestore();
      console_.mockRestore();
    }
    expect((await etat()).dossiers).toEqual(avant.dossiers);
  });

  it("crée, renomme, refuse un doublon de nom et un espace étranger", async () => {
    await seConnecter(await membre("transport"));
    const cree = await creerDossier({ nom: "Étapes", espace: "transport" });
    expect(cree).toMatchObject(reussite);
    await expect(creerDossier({ nom: "etapes", espace: "transport" })).resolves.toMatchObject({
      ok: false,
      erreurs: { nom: expect.any(Array) },
    });
    await expect(creerDossier({ nom: "Ici", espace: "protocole" })).resolves.toMatchObject(refus);
    await expect(
      renommerDossier({ id: cree.ok && cree.id, nom: "Parcours" }),
    ).resolves.toMatchObject(reussite);
  });

  it("interdit les cycles et ne supprime qu'un dossier vide", async () => {
    const chef = await responsable("transport");
    const haut = await dossierDocument({ auteurId: chef.id, commission: "transport", nom: "A" });
    const bas = await dossierDocument({
      auteurId: chef.id,
      commission: "transport",
      nom: "B",
      parentId: haut.id,
    });
    await seConnecter(chef);
    for (const parentId of [haut.id, bas.id]) {
      await expect(
        deplacerDossier({ id: haut.id, espace: "transport", parentId }),
      ).resolves.toMatchObject({ ok: false, erreurs: { parentId: expect.any(Array) } });
    }
    await expect(supprimerDossier(haut.id)).resolves.toMatchObject(refus);
    const jete = await document({
      auteurId: chef.id,
      commission: "transport",
      dossierId: bas.id,
      supprimeLe: new Date(),
    });
    await expect(supprimerDossier(bas.id)).resolves.toMatchObject(reussite);
    await expect(supprimerDossier(haut.id)).resolves.toMatchObject(reussite);
    expect(await db.document.findUnique({ where: { id: jete.id } })).toMatchObject({
      dossierId: null,
    });
  });

  it("changer d'espace : responsable seulement, contenu compris, visibilité vérifiée", async () => {
    const chef = await responsable("transport");
    const racine = await dossierDocument({ auteurId: chef.id, commission: "transport" });
    const sous = await dossierDocument({
      auteurId: chef.id,
      commission: "transport",
      nom: "Sous",
      parentId: racine.id,
    });
    const doc = await document({ auteurId: chef.id, commission: "transport", dossierId: sous.id });

    await seConnecter(await membre("transport"));
    await expect(deplacerDossier({ id: racine.id, espace: "commun" })).resolves.toMatchObject(
      refus,
    );
    await seConnecter(await administrateur());
    await expect(deplacerDossier({ id: racine.id, espace: "commun" })).resolves.toMatchObject(
      refus,
    );
    await expect(deplacerDossier({ id: racine.id, espace: "protocole" })).resolves.toMatchObject(
      reussite,
    );
    expect(await db.document.findUnique({ where: { id: doc.id } })).toMatchObject({
      commission: "protocole",
    });
    expect(await db.dossierDocument.findUnique({ where: { id: sous.id } })).toMatchObject({
      commission: "protocole",
      parentId: racine.id,
    });
  });
});

describe("document", () => {
  it("applique les droits de modification, statut et visibilité", async () => {
    const chef = await responsable("transport");
    const auteur = await membre("transport");
    const invite = await sansCommission();
    const doc = await document({ auteurId: auteur.id, commission: "transport" });

    await seConnecter(auteur);
    await expect(
      modifierDocument({ id: doc.id, titre: "Nouveau titre", etiquettes: ["Car"] }),
    ).resolves.toMatchObject(reussite);
    await expect(modifierDocument({ id: doc.id, description: "D" })).resolves.toMatchObject(
      reussite,
    );
    expect(await db.etiquetteDocument.count()).toBe(1);
    await expect(changerStatutDocument({ id: doc.id, statut: "VALIDE" })).resolves.toMatchObject(
      refus,
    );
    await expect(
      changerVisibiliteDocument({ id: doc.id, visibilite: "COMITE" }),
    ).resolves.toMatchObject(refus);
    await expect(comptesNommables({ espace: "transport" })).resolves.toMatchObject(refus);
    await expect(journalDocument({ documentId: doc.id })).resolves.toMatchObject(refus);
    await expect(journalGeneralDocuments()).resolves.toMatchObject(refus);

    await seConnecter(chef);
    await expect(
      changerVisibiliteDocument({ id: doc.id, visibilite: "RESTREINT", acces: [invite.id] }),
    ).resolves.toMatchObject(reussite);
    await expect(changerStatutDocument({ id: doc.id, statut: "ARCHIVE" })).resolves.toMatchObject(
      reussite,
    );
    await expect(modifierDocument({ id: doc.id, titre: "Refusé" })).resolves.toMatchObject(refus);
    const journal = await journalDocument({ documentId: doc.id });
    expect(journal.ok && journal.elements.map((e) => e.evenement)).toContain("VISIBILITE");
    expect(journal.ok && journal.elements.every((e) => e.acteur.id)).toBe(true);

    await seConnecter(invite);
    await expect(detailDocument(doc.id)).resolves.toMatchObject({
      ok: true,
      document: { acces: null, droits: { modifier: false, changerVisibilite: false } },
    });
    await seConnecter(chef);
    await changerVisibiliteDocument({ id: doc.id, visibilite: "COMMISSION" });
    expect(await db.accesDocument.count()).toBe(0);
    await seConnecter(invite);
    await expect(detailDocument(doc.id)).resolves.toMatchObject(refus);
  });

  it("déplacer vers l'espace commun impose une nouvelle visibilité", async () => {
    const chef = await responsable("transport");
    const doc = await document({ auteurId: chef.id, commission: "transport" });
    await seConnecter(chef);
    await expect(deplacerDocument({ id: doc.id, espace: "commun" })).resolves.toMatchObject({
      ok: false,
      erreurs: { visibilite: expect.any(Array) },
    });
    await expect(
      deplacerDocument({ id: doc.id, espace: "commun", visibilite: "COMITE" }),
    ).resolves.toMatchObject(reussite);
    expect(await db.document.findUnique({ where: { id: doc.id } })).toMatchObject({
      commission: null,
      visibilite: "COMITE",
    });
  });
});
