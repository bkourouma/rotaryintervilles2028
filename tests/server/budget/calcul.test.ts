// Exactitude des rapports sur le jeu de `./jeu` (valeurs attendues écrites à la main).
import { depense, ligneBudget, seConnecter, tresorier, viderBudget } from "./helpers";
import { jeuComplet } from "./jeu";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as exportCourant from "@/app/api/budget/export/route";
import {
  lireCompteRenduFinancier,
  lireSituationCommissions,
  lireTableauDeBordBudget,
  lireTresorerie,
} from "@/server/budget/actions/rapports";
import { ventiler } from "@/server/budget/calcul/recettes";
import { db } from "@/server/db";
import { annulerVersement } from "@/server/sponsors/actions/engagements";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-09-01T10:00:00Z"));
  await viderBudget();
});
afterEach(() => {
  vi.useRealTimers();
});

function reussite<T extends object>(resultat: { ok: true } | { ok: false; erreurs: object }) {
  if (!resultat.ok) throw new Error(JSON.stringify(resultat.erreurs));
  return resultat as unknown as T & { ok: true };
}

const DEPENSES = {
  prevuFcfa: 600_000,
  engageFcfa: 450_000,
  payeFcfa: 212_000,
  resteFcfa: 150_000,
  resteAPayerFcfa: 250_000,
  enAttenteValidationFcfa: 150_000,
  annuleFcfa: 92_000,
};

describe("ventilation d'un paiement", () => {
  it("répartit au plus fort reste, en entiers, sans rien perdre", () => {
    // 100 × 70/95 = 73,68 et 100 × 25/95 = 26,31 : le franc restant va au plus fort reste.
    expect(
      ventiler(100, [
        { formule: "PACK_GALA", tarifFcfa: 70_000 },
        { formule: "SIMPLE", tarifFcfa: 25_000 },
      ]),
    ).toEqual({ PACK_GALA: 74, SIMPLE: 26 });
    // À reste égal, l'ordre des formules.
    expect(
      ventiler(1, [
        { formule: "ROTARACT", tarifFcfa: 25_000 },
        { formule: "SIMPLE", tarifFcfa: 25_000 },
      ]),
    ).toEqual({ SIMPLE: 1, ROTARACT: 0 });
  });
});

describe("tableau de bord", () => {
  it("écarte les versements annulés, validés ou non, des recettes et de l'attente", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.admin);
    const aAnnuler = await db.versementSponsor.findMany({
      where: {
        annuleLe: null,
        OR: [{ montantRecuFcfa: 60_000 }, { montantRecuFcfa: 50_000 }],
      },
    });
    expect(aAnnuler).toHaveLength(2);
    for (const { id } of aAnnuler) {
      reussite(await annulerVersement({ id, motif: "Motif fictif" }));
    }
    expect(reussite(await lireTableauDeBordBudget())).toMatchObject({
      recettes: { sponsoring: { totalFcfa: 400_000 }, totalFcfa: 927_000 },
      alertes: { versementsSponsorsEnAttente: { nombre: 0 } },
    });
  });

  it("additionne recettes, dépenses, soldes et alertes", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.admin);
    const tableau = reussite<
      Extract<Awaited<ReturnType<typeof lireTableauDeBordBudget>>, { ok: true }>
    >(await lireTableauDeBordBudget());

    expect(tableau.recettes).toMatchObject({
      inscriptions: { totalFcfa: 245_000, tropPercuFcfa: 15_000 },
      cotisations: { totalFcfa: 200_000 },
      sponsoring: {
        totalFcfa: 460_000,
        parEntreprise: [
          { nom: "Société Fictive Alpha", montantFcfa: 400_000 },
          { nom: "Société Fictive Bêta", montantFcfa: 60_000 },
        ],
      },
      autres: { totalFcfa: 82_000 },
      totalFcfa: 987_000,
      prevuFcfa: 1_620_000,
      // 987 000 / 1 620 000 = 60,9 %.
      tauxRealisation: 61,
    });
    expect(tableau.recettes.inscriptions.parFormule.map((f) => f.montantFcfa)).toEqual([
      140_000, 40_000, 25_000, 25_000,
    ]);
    // Payé 212 000 / 600 000 = 35 % ; engagé 450 000 / 600 000 = 75 %.
    expect(tableau.depenses).toEqual({ ...DEPENSES, tauxExecution: 35, tauxEngagement: 75 });
    expect(tableau.soldes).toEqual({
      realiseFcfa: 775_000, // 987 000 − 212 000
      apresEngagementsFcfa: 525_000, // 775 000 − 250 000
      previsionnelFcfa: 1_020_000, // 1 620 000 − 600 000
    });
    expect(tableau.commissions.map((c) => [c.commission, c.payeFcfa, c.tauxExecution])).toEqual([
      ["transport", 212_000, 42],
      ["gala-restauration", 0, 0],
    ]);
    expect(tableau.alertes).toMatchObject({
      lignesDepassees: [{ libelle: "Repas fictif", depassementFcfa: 50_000 }],
      depensesEnAttente: { nombre: 1, totalFcfa: 150_000 },
      recettesEnAttente: { nombre: 1, totalFcfa: 10_000 },
      versementsSponsorsEnAttente: { nombre: 1 },
      payeesPuisAnnulees: {
        totalFcfa: 50_000,
        depenses: [
          {
            depenseId: jeu.perdue.id,
            montantFcfa: 50_000,
            rembourseFcfa: 0,
            resteARembourserFcfa: 50_000,
          },
        ],
      },
    });
    expect(tableau.dernierArrete).toBeNull();
    expect(tableau.posterieurAuDernierArrete).toBe(false);
  });

  it("ne recompte la sortie d'une dépense annulée qu'une fois le remboursement validé", async () => {
    const jeu = await jeuComplet();
    await db.recetteManuelle.updateMany({
      where: { depenseRembourseeId: jeu.remboursee.id },
      data: { valideeParId: null, valideeLe: null },
    });
    await seConnecter(jeu.simple);
    const tableau = await lireTableauDeBordBudget();
    expect(tableau).toMatchObject({
      recettes: { totalFcfa: 975_000 },
      depenses: { payeFcfa: 200_000 },
      soldes: { realiseFcfa: 775_000 },
      alertes: { payeesPuisAnnulees: { totalFcfa: 62_000 } },
    });
  });
});

describe("trésorerie", () => {
  const attendu = [
    ["2027-03", 95_000, 0, 95_000],
    ["2027-04", 410_000, 200_000, 305_000], // 150 000 + 200 000 + 60 000
    ["2027-05", 330_000, 12_000, 623_000],
    ["2027-06", 140_000, 0, 763_000],
    ["2027-07", 12_000, 0, 775_000],
  ];
  const lignes = (mois: { [cle: string]: unknown }[]) => mois.map((m) => Object.values(m));

  it("cumule mois par mois", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.simple);
    const resultat = await lireTresorerie({ du: "2027-03", au: "2027-07" });
    if (!resultat.ok) throw new Error("refus");
    expect(lignes(resultat.mois)).toEqual(attendu);
    expect(resultat).toMatchObject({
      soldeOuvertureFcfa: 0,
      totalEncaissementsFcfa: 987_000,
      totalDecaissementsFcfa: 212_000,
      soldeClotureFcfa: 775_000,
    });
  });

  it("reprend ce qui précède la période en solde d'ouverture", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.simple);
    const resultat = await lireTresorerie({ du: "2027-05", au: "2027-05" });
    expect(resultat).toMatchObject({ soldeOuvertureFcfa: 305_000, soldeClotureFcfa: 623_000 });
  });

  it("prend par défaut les mois de la première à la dernière opération, ou l'exercice", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.simple);
    expect(await lireTresorerie()).toMatchObject({ du: "2027-03", au: "2027-07" });
    await db.exerciceBudget.create({
      data: { dateDebut: "2027-01-15", dateFin: "2027-12-31", modifieParId: jeu.admin.id },
    });
    expect(await lireTresorerie({})).toMatchObject({ du: "2027-01", au: "2027-12" });
  });
});

describe("compte rendu et situation par commission", () => {
  it("compare prévu et réalisé, et présente à part ce qui ne compte pas", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.habilite);
    const resultat = await lireCompteRenduFinancier();
    if (!resultat.ok) throw new Error("refus");
    const cr = resultat.compteRendu;
    expect(
      cr.prevuRealise.lignes.map((l) => [l.libelle, l.prevuFcfa, l.realiseFcfa, l.tauxRealisation]),
    ).toEqual([
      ["Pack complet", 280_000, 140_000, 50],
      ["Pack sans dîner", 0, 40_000, null],
      ["Inscription simple", 0, 25_000, null],
      ["Rotaractien", 0, 25_000, null],
      ["Cotisations des clubs", 400_000, 200_000, 50],
      ["Sponsoring", 920_000, 460_000, 50],
      ["Autres", 0, 12_000, null],
      ["Dons", 20_000, 30_000, 150],
      ["Subventions", 0, 40_000, null],
    ]);
    expect(cr.horsTresorerie).toEqual({
      apportsEnNature: {
        totalFcfa: 250_000,
        parEntreprise: [
          { entrepriseId: jeu.c.id, nom: "Société Fictive Gamma", montantFcfa: 250_000 },
        ],
      },
      encaisseSurAnnules: {
        inscriptionsFcfa: 70_000,
        cotisationsFcfa: 200_000,
        totalFcfa: 270_000,
      },
    });
    expect(cr.depenses.total).toEqual(DEPENSES);
    expect(cr.resultat).toEqual({ realiseFcfa: 775_000, apresEngagementsFcfa: 525_000 });
  });

  it("détaille chaque commission, filtrable", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.simple);
    const tout = await lireSituationCommissions();
    if (!tout.ok) throw new Error("refus");
    expect(tout.total).toMatchObject(DEPENSES);
    expect(tout.commissions).toHaveLength(13);
    const transport = await lireSituationCommissions({ commission: "transport" });
    if (!transport.ok) throw new Error("refus");
    expect(transport.commissions).toHaveLength(1);
    expect(transport.total).toMatchObject({ engageFcfa: 300_000, resteFcfa: 200_000 });
    expect(transport.commissions[0].lignes[0].depenses).toHaveLength(5);
  });
});

describe("seconde approbation", () => {
  it("signale, parmi les dépenses en attente, celles qui attendent un administrateur", async () => {
    const [saisisseur, approbateur] = [await tresorier(), await tresorier()];
    const { id: ligneId } = await ligneBudget({ auteurId: saisisseur.id });
    const commune = { ligneId, saisieParId: saisisseur.id };
    const attendAdmin = await depense({ ...commune, montantFcfa: 500 });
    const premiere = await depense({ ...commune, montantFcfa: 600 });
    const validee = await depense({ ...commune, valideeParId: approbateur.id });
    await db.approbationDepense.create({
      data: { depenseId: attendAdmin.id, approbateurId: approbateur.id },
    });
    await db.reglageBudget.create({
      data: { seuilSecondeApprobationFcfa: 200, modifieParId: saisisseur.id },
    });
    await seConnecter(saisisseur);
    const situation = await lireSituationCommissions({ commission: "transport" });
    if (!situation.ok) throw new Error("refus");
    const lues = new Map(
      situation.commissions[0].lignes[0].depenses.map((d) => [d.id, d.administrateurRequis]),
    );
    expect(lues.get(attendAdmin.id)).toBe(true);
    expect(lues.get(premiere.id)).toBe(false);
    expect(lues.get(validee.id)).toBeUndefined();
  });
});

describe("détail du sponsoring", () => {
  const NOMS = /Société Fictive|parEntreprise/;

  it("est absent, clés comprises, pour un compte non habilité", async () => {
    const jeu = await jeuComplet();
    for (const compte of [jeu.simple, jeu.caisse]) {
      await seConnecter(compte);
      const tableau = await lireTableauDeBordBudget();
      const rendu = await lireCompteRenduFinancier();
      if (!tableau.ok || !rendu.ok) throw new Error("refus");
      expect(Object.keys(tableau.recettes.sponsoring)).toEqual(["totalFcfa"]);
      expect(Object.keys(rendu.compteRendu.recettes.sponsoring)).toEqual(["totalFcfa"]);
      expect(Object.keys(rendu.compteRendu.horsTresorerie.apportsEnNature)).toEqual(["totalFcfa"]);
      for (const lecture of [tableau, rendu, await lireTresorerie()]) {
        expect(JSON.stringify(lecture)).not.toMatch(NOMS);
      }
      const csv = await (await exportCourant.GET()).text();
      expect(csv).not.toMatch(NOMS);
      expect(csv).not.toContain("Détail du sponsoring");
    }
  });

  it("figure dans le CSV d'un compte habilité, journalisé et sans cache", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.habilite);
    const reponse = await exportCourant.GET();
    expect(reponse.status).toBe(200);
    expect(reponse.headers.get("cache-control")).toBe("private, no-store");
    const csv = await reponse.text();
    expect(csv).toContain('"Détail du sponsoring";"";"Société Fictive Alpha";;400000;;;');
    expect(csv).toContain('"Résultat";"Réalisé";"";;775000;;;');
    expect(await db.journalAudit.findFirst({ where: { action: "EXPORT_CSV" } })).toMatchObject({
      acteur: jeu.habilite.id,
      cible: "budget",
    });
  });
});

it("refuse tout rapport sans session", async () => {
  await jeuComplet();
  for (const lecture of [
    lireTableauDeBordBudget,
    lireTresorerie,
    lireSituationCommissions,
    lireCompteRenduFinancier,
  ]) {
    expect(await lecture()).toEqual({ ok: false, erreurs: { _global: ["Accès refusé."] } });
  }
  expect((await exportCourant.GET()).status).toBe(401);
  expect(exportCourant.HEAD().status).toBe(405);
  expect(await db.journalAudit.count()).toBe(0);
});
