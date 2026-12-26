import {
  activite,
  administrateur,
  depense,
  document,
  dossierDocument,
  ligneBudget,
  membre,
  responsable,
  sansCommission,
  seConnecter,
  viderDocuments,
} from "./helpers";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/server/db";
import {
  arborescenceDossiers,
  detailDocument,
  documentsLies,
  documentsRecents,
  espacesDocuments,
  mesDocuments,
  rechercherDocuments,
} from "@/server/documents/actions/lectures";
import { delierDocument, lierDocument } from "@/server/documents/actions/liens";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(viderDocuments);

const titres = (lus: { titre: string }[]) => lus.map((d) => d.titre).sort();

async function jeu() {
  const chef = await responsable("transport");
  const equipier = await membre("transport");
  const dehors = await sansCommission();
  const dossier = await dossierDocument({
    auteurId: chef.id,
    commission: "transport",
    nom: "Cars",
  });
  const commun = { auteurId: chef.id, commission: "transport", dossierId: dossier.id };
  const ouvert = await document({
    ...commun,
    titre: "Élan ouvert",
    visibilite: "COMITE",
    etiquettes: [{ cle: "secret", libelle: "Secret" }],
  });
  const interne = await document({ ...commun, titre: "Interne secret" });
  const restreint = await document({
    ...commun,
    titre: "Restreint secret",
    visibilite: "RESTREINT",
  });
  const jete = await document({
    ...commun,
    titre: "Jeté secret",
    visibilite: "COMITE",
    supprimeLe: new Date(),
  });
  return { chef, equipier, dehors, dossier, ouvert, interne, restreint, jete };
}

describe("recherche", () => {
  it("ne montre ni ne compte aucun document invisible", async () => {
    const { dehors, equipier, dossier } = await jeu();

    await seConnecter(dehors);
    const lu = await rechercherDocuments({ texte: "SECRET" });
    expect(lu).toMatchObject({ ok: true, total: 1, pages: 1 });
    expect(lu.ok && titres(lu.elements)).toEqual(["Élan ouvert"]);
    // Ni le nom ni l'identifiant du dossier d'un espace fermé, même pour le filtrer.
    expect(lu.ok && lu.elements[0].dossierId).toBeNull();
    await expect(rechercherDocuments({ dossierId: dossier.id })).resolves.toMatchObject({
      total: 0,
    });
    const espaces = await espacesDocuments();
    expect(espaces.ok && espaces.espaces.map((e) => e.commission)).toEqual([null]);
    await expect(arborescenceDossiers({ espace: "transport" })).resolves.toMatchObject({
      ok: false,
    });
    const recents = await documentsRecents();
    expect(recents.ok && recents.documents).toHaveLength(1);
    await expect(mesDocuments()).resolves.toMatchObject({ total: 0 });

    await seConnecter(equipier);
    await expect(rechercherDocuments({ texte: "secret" })).resolves.toMatchObject({ total: 2 });
    await expect(arborescenceDossiers({ espace: "transport" })).resolves.toMatchObject({
      ok: true,
      dossiers: [{ nom: "Cars", documents: 2, droits: { supprimer: false } }],
    });
  });

  it("filtre sans accents, par type et statut, trie et pagine", async () => {
    const { chef } = await jeu();
    await seConnecter(chef);

    await expect(rechercherDocuments({ texte: "elan" })).resolves.toMatchObject({ total: 1 });
    await expect(
      rechercherDocuments({ texte: "document-fictif", type: "pdf", espace: "transport" }),
    ).resolves.toMatchObject({ total: 3 });
    await expect(rechercherDocuments({ type: "docx" })).resolves.toMatchObject({ total: 0 });
    await expect(rechercherDocuments({ statut: "VALIDE" })).resolves.toMatchObject({
      total: 0,
    });
    await expect(rechercherDocuments({ du: "2040-01-01" })).resolves.toMatchObject({
      total: 0,
    });
    const page = await rechercherDocuments({ tri: "TITRE", page: 2, parPage: 2 });
    expect(page).toMatchObject({ total: 3, pages: 2 });
    expect(page.ok && titres(page.elements)).toEqual(["Restreint secret"]);
  });
});

describe("liens", () => {
  it("lie sans dupliquer le fichier et sans ouvrir de droit", async () => {
    const { chef, equipier, restreint, ouvert } = await jeu();
    const cible = await activite({ auteurId: restreint.auteurId, commission: "transport" });
    const lien = { type: "activite", cibleId: cible.id };
    await seConnecter(chef);

    const premier = await lierDocument({ ...lien, documentId: restreint.id });
    const second = await lierDocument({ ...lien, documentId: restreint.id });
    expect(premier).toEqual(second);
    await lierDocument({ ...lien, documentId: ouvert.id });
    expect(await db.lienDocument.count()).toBe(2);
    expect(await db.fichierDocument.count()).toBe(4);
    const tous = await documentsLies(lien);
    expect(tous.ok && tous.documents).toHaveLength(2);

    await seConnecter(equipier);
    const vus = await documentsLies(lien);
    expect(vus.ok && titres(vus.documents)).toEqual(["Élan ouvert"]);
    await expect(detailDocument(restreint.id)).resolves.toMatchObject({ ok: false });

    await seConnecter(chef);
    await expect(delierDocument({ ...lien, documentId: restreint.id })).resolves.toMatchObject({
      ok: true,
    });
    expect(await db.lienDocument.count()).toBe(1);
  });

  it("présente un document lié à une dépense comme une référence", async () => {
    const { chef, ouvert } = await jeu();
    const { id: ligneId } = await ligneBudget({ auteurId: chef.id });
    const cible = await depense({ ligneId, saisieParId: chef.id });
    const lien = { type: "depense", cibleId: cible.id };
    const libelle = "Document de référence (ne vaut pas justificatif)";
    await seConnecter(await administrateur());

    await expect(lierDocument({ ...lien, documentId: ouvert.id })).resolves.toMatchObject({
      ok: true,
      libelle,
    });
    await expect(detailDocument(ouvert.id)).resolves.toMatchObject({
      document: { liens: [{ type: "depense", libelle }] },
    });
    await expect(documentsLies(lien)).resolves.toMatchObject({
      documents: [{ libelleLien: libelle }],
    });
    await expect(delierDocument({ ...lien, documentId: ouvert.id })).resolves.toMatchObject({
      ok: true,
      libelle,
    });
  });

  it.each([
    ["validée", {}],
    ["payée", { statut: "PAYEE" }],
    ["annulée", { annuleeLe: new Date() }],
  ] as const)("ne lie ni ne délie sur une dépense %s, et le dit", async (etat, champs) => {
    const { chef, ouvert, interne, dehors } = await jeu();
    const admin = await administrateur();
    const { id: ligneId } = await ligneBudget({ auteurId: chef.id });
    const cible = await depense({ ligneId, saisieParId: chef.id });
    const lien = { type: "depense", cibleId: cible.id };
    await seConnecter(admin);
    await expect(lierDocument({ ...lien, documentId: ouvert.id })).resolves.toMatchObject({
      ok: true,
    });
    await db.depense.update({
      where: { id: cible.id },
      data: "annuleeLe" in champs ? champs : { ...champs, valideeParId: admin.id },
    });

    const message = `Cette dépense est ${etat}\u00A0: ses documents liés ne peuvent plus être modifiés.`;
    for (const action of [
      () => lierDocument({ ...lien, documentId: interne.id }),
      () => delierDocument({ ...lien, documentId: ouvert.id }),
    ]) {
      await expect(action()).resolves.toMatchObject({ erreurs: { _global: [message] } });
    }
    expect(await db.lienDocument.count()).toBe(1);

    // Qui ne voit pas le document n'apprend rien de l'état de la dépense, et une cible
    // inexistante ne se distingue pas. (Tout compte actif voit les dépenses.)
    await seConnecter(dehors);
    for (const refus of [
      await delierDocument({ ...lien, documentId: interne.id }),
      await delierDocument({ ...lien, cibleId: "inconnue", documentId: ouvert.id }),
    ]) {
      expect(refus.ok).toBe(false);
      expect(JSON.stringify(refus)).toContain("introuvable");
      expect(JSON.stringify(refus)).not.toContain(etat);
    }
  });

  it("exige de voir la cible et de voir le document", async () => {
    const { dehors, ouvert, restreint, equipier } = await jeu();
    const cible = await activite({ auteurId: restreint.auteurId, commission: "transport" });
    const lien = { type: "activite", cibleId: cible.id };
    await seConnecter(await administrateur());
    await lierDocument({ ...lien, documentId: ouvert.id });

    await seConnecter(dehors);
    await expect(documentsLies(lien)).resolves.toMatchObject({ ok: false });
    await expect(detailDocument(ouvert.id)).resolves.toMatchObject({
      ok: true,
      document: { liens: [], dossier: null, acces: null },
    });
    await expect(lierDocument({ ...lien, documentId: ouvert.id })).resolves.toMatchObject({
      ok: false,
    });

    await seConnecter(equipier);
    await expect(lierDocument({ ...lien, documentId: restreint.id })).resolves.toMatchObject({
      ok: false,
    });
    // Voit les deux, mais n'est pas affecté à l'activité : ne peut pas y joindre.
    await expect(delierDocument({ ...lien, documentId: ouvert.id })).resolves.toMatchObject({
      ok: false,
    });
  });
});
