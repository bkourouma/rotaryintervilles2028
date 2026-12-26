// Recettes saisies à la main et paramètres : droits de chaque action, double regard,
// remboursement, justificatif.
import {
  administrateur,
  depense,
  document,
  habiliteSponsoring,
  ligneBudget,
  recetteManuelle,
  sansCommission,
  seConnecter,
  seDeconnecter,
  tresorier,
  viderBudget,
} from "./helpers";

import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  creerCategorieRecette,
  definirExercice,
  lireParametresBudget,
  modifierCategorieRecette,
} from "@/server/budget/actions/parametres";
import {
  annulerRecette,
  listerRecettes,
  modifierRecette,
  saisirRecette,
  supprimerRecette,
  validerRecette,
} from "@/server/budget/actions/recettes";
import { RECETTE_MODIFIEE } from "@/server/budget/recettes";
import { db } from "@/server/db";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(viderBudget);

const SAISIE = {
  categorieId: "don",
  libelle: "Don fictif",
  montantFcfa: "1 500",
  date: "2026-01-15",
};
const REFUS = { ok: false, erreurs: { _global: ["Accès refusé."] } };
const INTERDIT = { ok: false, erreurs: { _global: expect.any(Array) } };

async function saisie(surcharges: object = {}) {
  const resultat = await saisirRecette({ ...SAISIE, ...surcharges });
  if (!resultat.ok) throw new Error(JSON.stringify(resultat.erreurs));
  return resultat.id;
}

describe("état lu à l'écran (empreinte)", () => {
  async function aValider() {
    const [auteur, valideur] = [await tresorier(), await tresorier()];
    const piece = await document({ auteurId: auteur.id });
    await seConnecter(auteur);
    const id = await saisie({ documentId: piece.id });
    await seConnecter(valideur);
    const lire = async () => {
      const liste = await listerRecettes();
      if (!liste.ok) throw new Error("refus");
      return liste.elements[0].empreinte;
    };
    return { id, auteur, lire, piece };
  }
  const REFUS_MODIFIEE = { ok: false, erreurs: { _global: [RECETTE_MODIFIEE] } };

  it("refuse une recette corrigée depuis sa lecture", async () => {
    const { id, auteur, lire } = await aValider();
    const empreinte = await lire();
    await db.recetteManuelle.update({
      where: { id },
      data: { montantFcfa: 9, modifieeParId: auteur.id },
    });
    await expect(validerRecette({ recetteId: id, empreinte })).resolves.toEqual(REFUS_MODIFIEE);
    await expect(validerRecette({ recetteId: id, empreinte: await lire() })).resolves.toEqual({
      ok: true,
      id,
    });
  });

  it("refuse quand le justificatif a reçu une nouvelle version", async () => {
    const { id, auteur, lire, piece } = await aValider();
    const empreinte = await lire();
    const version = await db.versionDocument.findFirstOrThrow({
      where: { documentId: piece.id },
    });
    await db.versionDocument.create({
      data: {
        documentId: piece.id,
        numero: version.numero + 1,
        fichierId: version.fichierId,
        auteurId: auteur.id,
      },
    });
    await expect(validerRecette({ recetteId: id, empreinte })).resolves.toEqual(REFUS_MODIFIEE);
  });

  it("de deux validations simultanées avec la même empreinte, une seule réussit", async () => {
    const { id, lire } = await aValider();
    const empreinte = await lire();
    const issues = await Promise.all([
      validerRecette({ recetteId: id, empreinte }),
      validerRecette({ recetteId: id, empreinte }),
    ]);
    expect(issues.filter((issue) => issue.ok)).toEqual([{ ok: true, id }]);
    expect(issues.filter((issue) => !issue.ok)).toEqual([REFUS_MODIFIEE]);
  });

  it("sans empreinte, valide comme avant", async () => {
    const { id } = await aValider();
    await db.recetteManuelle.update({ where: { id }, data: { montantFcfa: 9 } });
    await expect(validerRecette({ recetteId: id })).resolves.toEqual({ ok: true, id });
  });
});

describe("droits", () => {
  it("saisie, modification, suppression et validation : trésorerie ou administrateur", async () => {
    const [admin, caisse, autre, habilite, simple] = [
      await administrateur(),
      await tresorier(),
      await tresorier(),
      await habiliteSponsoring(),
      await sansCommission(),
    ];
    await seConnecter(caisse);
    const id = await saisie();
    for (const compte of [habilite, simple]) {
      await seConnecter(compte);
      expect(await saisirRecette(SAISIE)).toEqual(INTERDIT);
      expect(await modifierRecette({ recetteId: id, montantFcfa: 2 })).toEqual(INTERDIT);
      expect(await supprimerRecette({ recetteId: id })).toEqual(INTERDIT);
      expect(await validerRecette({ recetteId: id })).toEqual(INTERDIT);
      expect(await annulerRecette({ recetteId: id, motif: "Motif fictif" })).toEqual(INTERDIT);
      // Tout compte actif lit la liste.
      expect(await listerRecettes()).toMatchObject({ ok: true, total: 1 });
    }
    expect(await db.recetteManuelle.count()).toBe(1);

    await seConnecter(autre);
    expect(await validerRecette({ recetteId: id })).toEqual({ ok: true, id });
    // Validée : ni correction ni suppression, et l'annulation revient à un administrateur.
    expect(await modifierRecette({ recetteId: id, montantFcfa: 2 })).toEqual(INTERDIT);
    expect(await supprimerRecette({ recetteId: id })).toEqual(INTERDIT);
    expect(await annulerRecette({ recetteId: id, motif: "Motif fictif" })).toEqual(INTERDIT);
    await seConnecter(admin);
    expect(await annulerRecette({ recetteId: id, motif: "" })).toMatchObject({
      erreurs: { motif: expect.any(Array) },
    });
    expect(await annulerRecette({ recetteId: id, motif: "Motif fictif" })).toEqual({ ok: true, id });
    expect(await annulerRecette({ recetteId: id, motif: "Motif fictif" })).toEqual(INTERDIT);
    expect(await listerRecettes({ statut: "ANNULEE" })).toMatchObject({ total: 1 });

    const autreId = await saisie();
    expect(await supprimerRecette({ recetteId: autreId })).toEqual({ ok: true, id: autreId });
    // Le journal ne porte ni montant ni motif.
    const journal = await db.journalAudit.findMany();
    expect(JSON.stringify(journal)).not.toMatch(/Motif fictif|Don fictif/);
    // Le montant se cherche hors identifiants et horodatages, qui peuvent le contenir par hasard.
    expect(JSON.stringify(journal.map(({ action, details }) => [action, details]))).not.toContain(
      "1500",
    );
  });

  it("personne ne valide ce qu'il a saisi ou modifié, même avant une autre correction", async () => {
    const [admin, caisse, autre] = [await administrateur(), await tresorier(), await tresorier()];
    await seConnecter(admin);
    const id = await saisie();
    expect(await validerRecette({ recetteId: id })).toEqual(INTERDIT);
    await seConnecter(caisse);
    expect(await modifierRecette({ recetteId: id, montantFcfa: 10 })).toMatchObject({ ok: true });
    expect(await validerRecette({ recetteId: id })).toEqual(INTERDIT);
    // Une correction ultérieure d'un autre compte ne lève pas l'empêchement.
    await seConnecter(autre);
    await modifierRecette({ recetteId: id, montantFcfa: 11 });
    await seConnecter(caisse);
    expect(await validerRecette({ recetteId: id })).toEqual(INTERDIT);
    const liste = await listerRecettes();
    expect(liste.ok && liste.elements[0].droits.valider).toBe(false);
    expect((await db.recetteManuelle.findUniqueOrThrow({ where: { id } })).valideeParId).toBeNull();
  });

  it("refuse tout sans session", async () => {
    const { id: saisieParId } = await tresorier();
    const { id: recetteId } = await recetteManuelle({ saisieParId });
    seDeconnecter();
    for (const appel of [
      () => listerRecettes(),
      () => saisirRecette(SAISIE),
      () => modifierRecette({ recetteId }),
      () => supprimerRecette({ recetteId }),
      () => validerRecette({ recetteId }),
      () => annulerRecette({ recetteId, motif: "Motif fictif" }),
      () => lireParametresBudget(),
      () => definirExercice({}),
      () => creerCategorieRecette({ libelle: "Fictive" }),
      () => modifierCategorieRecette({ categorieId: "don", active: false }),
    ]) {
      expect(await appel()).toEqual(REFUS);
    }
    expect(await db.recetteManuelle.count()).toBe(1);
  });
});

describe("contrôles de saisie", () => {
  it("refuse une date future, un montant décimal et une catégorie désactivée", async () => {
    await seConnecter(await tresorier());
    expect(await saisirRecette({ ...SAISIE, date: "2039-01-01" })).toMatchObject({
      erreurs: { date: expect.any(Array) },
    });
    expect(await saisirRecette({ ...SAISIE, montantFcfa: "1.5" })).toMatchObject({
      erreurs: { montantFcfa: expect.any(Array) },
    });
    await db.categorieRecette.update({ where: { id: "don" }, data: { active: false } });
    expect(await saisirRecette(SAISIE)).toMatchObject({
      erreurs: { categorieId: expect.any(Array) },
    });
  });

  it("n'accepte en remboursement qu'une dépense payée puis annulée, sans la dépasser", async () => {
    const caisse = await tresorier();
    const { id: ligneId } = await ligneBudget({ auteurId: caisse.id });
    const commune = { ligneId, saisieParId: caisse.id, montantFcfa: 2000 };
    const payee = await depense({ ...commune, statut: "PAYEE" });
    const annulee = await depense({ ...commune, annuleeLe: new Date() });
    const perdue = await depense({ ...commune, statut: "PAYEE", annuleeLe: new Date() });
    await seConnecter(caisse);
    for (const { id } of [payee, annulee]) {
      expect(await saisirRecette({ ...SAISIE, depenseRembourseeId: id })).toMatchObject({
        erreurs: { depenseRembourseeId: expect.any(Array) },
      });
    }
    await saisie({ depenseRembourseeId: perdue.id });
    expect(await saisirRecette({ ...SAISIE, depenseRembourseeId: perdue.id })).toMatchObject({
      erreurs: { montantFcfa: expect.any(Array) },
    });
  });

  it("n'accepte qu'un justificatif que le compte voit, au valideur aussi", async () => {
    const admin = await administrateur();
    const caisse = await tresorier();
    const autre = await tresorier();
    const { id: cache } = await document({ auteurId: admin.id, visibilite: "RESTREINT" });
    const { id: partage } = await document({
      auteurId: admin.id,
      visibilite: "RESTREINT",
      acces: [caisse.id],
    });
    await seConnecter(caisse);
    expect(await saisirRecette({ ...SAISIE, documentId: cache })).toMatchObject({
      erreurs: { documentId: expect.any(Array) },
    });
    const id = await saisie({ documentId: partage });
    await seConnecter(autre);
    const liste = await listerRecettes();
    expect(liste.ok && liste.elements[0]).toMatchObject({ aJustificatif: true, documentId: null });
    expect(await validerRecette({ recetteId: id })).toMatchObject({
      erreurs: { documentId: expect.any(Array) },
    });
    await seConnecter(admin);
    expect(await validerRecette({ recetteId: id })).toEqual({ ok: true, id });
  });
});

describe("paramètres", () => {
  it("réservés à l'administrateur, lus par tous", async () => {
    for (const compte of [await tresorier(), await habiliteSponsoring()]) {
      await seConnecter(compte);
      expect(await definirExercice({})).toEqual(INTERDIT);
      expect(await creerCategorieRecette({ libelle: "Fictive" })).toEqual(INTERDIT);
      expect(await modifierCategorieRecette({ categorieId: "don", active: false })).toEqual(
        INTERDIT,
      );
      expect(await lireParametresBudget()).toMatchObject({ ok: true, devise: "FCFA" });
    }
    await seConnecter(await administrateur());
    expect(await definirExercice({ dateDebut: "2027-02-01", dateFin: "2027-01-01" })).toMatchObject(
      { erreurs: { dateFin: expect.any(Array) } },
    );
    expect(await definirExercice({ dateDebut: "2027-01-01", dateFin: "" })).toMatchObject({
      ok: true,
      dateFin: null,
    });
    expect(await creerCategorieRecette({ libelle: "DONS" })).toMatchObject({
      erreurs: { libelle: expect.any(Array) },
    });
    const creee = await creerCategorieRecette({ libelle: "Tombola fictive" });
    if (!creee.ok) throw new Error("refus");
    expect(
      await modifierCategorieRecette({ categorieId: creee.id, active: false }),
    ).toMatchObject({ ok: true });
    const lu = await lireParametresBudget();
    expect(lu.ok && lu.categories.find((c) => c.id === creee.id)?.active).toBe(false);
  });
});
