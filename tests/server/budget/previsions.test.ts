import {
  administrateur,
  habiliteSponsoring,
  sansCommission,
  seConnecter,
  seDeconnecter,
  tresorier,
  viderBudget,
} from "./helpers";

import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  creerPrevision,
  importerPrevisions,
  listerPrevisions,
  modifierPrevision,
  supprimerPrevision,
} from "@/server/budget/actions/previsions";
import { db } from "@/server/db";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(viderBudget);

const INTERDIT = { ok: false, erreurs: { _global: expect.any(Array) } };
const ENTETE = "type;cible;libellé;montant prévu";

describe("prévisions", () => {
  it("créées, modifiées et supprimées par la trésorerie ou un administrateur", async () => {
    await seConnecter(await tresorier());
    const creee = await creerPrevision({
      type: "INSCRIPTION",
      formule: "SIMPLE",
      montantPrevuFcfa: 500,
    });
    if (!creee.ok) throw new Error(JSON.stringify(creee.erreurs));
    expect(
      await creerPrevision({ type: "INSCRIPTION", formule: "SIMPLE", montantPrevuFcfa: 1 }),
    ).toMatchObject({ erreurs: { libelle: expect.any(Array) } });
    expect(await creerPrevision({ type: "INSCRIPTION", montantPrevuFcfa: 1 })).toMatchObject({
      erreurs: { formule: expect.any(Array) },
    });
    for (const compte of [await habiliteSponsoring(), await sansCommission()]) {
      await seConnecter(compte);
      expect(await creerPrevision({ type: "COTISATION_CLUB", montantPrevuFcfa: 1 })).toEqual(
        INTERDIT,
      );
      expect(await modifierPrevision({ previsionId: creee.id, montantPrevuFcfa: 1 })).toEqual(
        INTERDIT,
      );
      expect(await supprimerPrevision({ previsionId: creee.id })).toEqual(INTERDIT);
      expect(await importerPrevisions({ contenu: "COTISATION_CLUB;;;1" })).toEqual(INTERDIT);
      expect(await listerPrevisions()).toMatchObject({ ok: true, totalFcfa: 500 });
    }
    await seConnecter(await administrateur());
    expect(await modifierPrevision({ previsionId: creee.id, montantPrevuFcfa: 700 })).toMatchObject(
      { ok: true },
    );
    expect(await listerPrevisions()).toMatchObject({ totalFcfa: 700 });
    expect(await supprimerPrevision({ previsionId: creee.id })).toMatchObject({ ok: true });
    expect(await db.previsionRecette.count()).toBe(0);
  });

  it("ne garde aucun libellé saisi pour le sponsoring, visible de tous", async () => {
    await seConnecter(await tresorier());
    await creerPrevision({
      type: "SPONSORING",
      libelle: "Société Fictive n° 1",
      montantPrevuFcfa: 5,
    });
    const liste = await listerPrevisions();
    expect(liste.ok && liste.previsions[0].libelle).toBe("Sponsoring");
  });

  it("refuse tout sans session", async () => {
    seDeconnecter();
    const refus = { ok: false, erreurs: { _global: ["Accès refusé."] } };
    for (const appel of [
      listerPrevisions,
      () => creerPrevision({}),
      () => modifierPrevision({}),
      () => supprimerPrevision({}),
      () => importerPrevisions({ contenu: "x" }),
    ]) {
      expect(await appel()).toEqual(refus);
    }
  });
});

describe("import CSV", () => {
  it("signale chaque ligne fautive et ne crée alors rien", async () => {
    await seConnecter(await tresorier());
    const contenu = [
      ENTETE,
      "COTISATION_CLUB;;;1000",
      "Inscriptions;Inconnue;;10",
      "Autres recettes;Dons;;1,5",
      "Mécénat;;;10",
      "COTISATION_CLUB;;;2000",
      "Sponsoring;Dons;;10",
      "SPONSORING;;10",
    ].join("\r\n");
    const resultat = await importerPrevisions({ contenu });
    expect(resultat.ok).toBe(false);
    expect(!resultat.ok && Object.keys(resultat.erreurs)).toEqual([
      "ligne.3",
      "ligne.4",
      "ligne.5",
      "ligne.6",
      "ligne.7",
      "ligne.8",
    ]);
    expect(await db.previsionRecette.count()).toBe(0);
  });

  it("crée les lignes, ignore les identiques et refuse un autre montant", async () => {
    await seConnecter(await tresorier());
    const contenu = [
      ENTETE,
      "Inscriptions;Pack complet;;70 000",
      "AUTRE;don;Collecte fictive;0",
      "Sponsoring;;Ignoré;300",
    ].join("\n");
    expect(await importerPrevisions({ contenu })).toEqual({ ok: true, creees: 3, ignorees: 0 });
    expect(await importerPrevisions({ contenu })).toEqual({ ok: true, creees: 0, ignorees: 3 });
    expect(await importerPrevisions({ contenu: "SPONSORING;;;301" })).toMatchObject({
      erreurs: { "ligne.1": expect.any(Array) },
    });
    expect(await importerPrevisions({ contenu: ENTETE })).toMatchObject({
      erreurs: { contenu: expect.any(Array) },
    });
    expect(await listerPrevisions()).toMatchObject({ totalFcfa: 70_300 });
  });
});
