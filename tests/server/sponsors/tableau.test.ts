import {
  administrateur,
  contrepartie,
  echange,
  engagement,
  entreprise,
  habiliteSponsoring,
  objectifSponsoring,
  sansCommission,
  seConnecter,
  seDeconnecter,
  tresorier,
  versementRecu,
  versementValide,
  viderSponsors,
} from "./helpers";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/server/db";
import { ajouterJours, aujourdhui } from "@/server/projet/dates";
import * as actions from "@/server/sponsors/actions/tableau";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(viderSponsors);

const HIER = ajouterJours(aujourdhui(), -1);

async function jeu() {
  const porteur = await habiliteSponsoring();
  const valideur = await administrateur();
  const creer = (etape: "CONFIRME" | "REFUSE" | "EN_NEGOCIATION") =>
    entreprise({ creeParId: porteur.id, porteurId: porteur.id, etape });
  const confirmee = await creer("CONFIRME");
  const nature = await creer("CONFIRME");
  const refusee = await creer("REFUSE");
  await engagement({ entrepriseId: confirmee.id, montantPromisFcfa: 1000 });
  await engagement({ entrepriseId: nature.id, nature: "EN_NATURE", valeurEstimeeFcfa: 300 });
  await engagement({ entrepriseId: refusee.id, montantPromisFcfa: 9000 });
  const recu = { entrepriseId: confirmee.id, recuSaisiParId: porteur.id };
  await versementValide({ ...recu, montantAttenduFcfa: 250, valideParId: valideur.id });
  await versementRecu({ ...recu, montantAttenduFcfa: 100 });
  await versementValide({
    ...recu,
    montantAttenduFcfa: 777,
    valideParId: valideur.id,
    annuleLe: new Date(),
  });
  await echange({ entrepriseId: confirmee.id, auteurId: porteur.id, relanceLe: HIER });
  await echange({
    entrepriseId: confirmee.id,
    auteurId: porteur.id,
    relanceLe: HIER,
    relanceFaiteLe: new Date(),
  });
  await contrepartie({ entrepriseId: confirmee.id, echeance: HIER });
  await contrepartie({ entrepriseId: confirmee.id, echeance: HIER, statut: "FAITE" });
  return { porteur, valideur, confirmee };
}

describe("tableau de bord", () => {
  it("calcule les totaux côté serveur pour un habilité", async () => {
    const { porteur, valideur } = await jeu();
    await objectifSponsoring(2000, valideur.id);
    await seConnecter(porteur);
    const tableau = await actions.lireTableauSponsoring();
    if (!tableau.ok) throw new Error("refusé");
    expect(tableau.totaux).toEqual({
      promisConfirmesFcfa: 1000,
      encaisseTotalFcfa: 250,
      encaisseConfirmesFcfa: 250,
      resteAEncaisserConfirmesFcfa: 750,
      tropPercuConfirmesFcfa: 0,
      enAttenteValidationTotalFcfa: 100,
    });
    expect(tableau.enNature).toEqual({ nombre: 1, valeurEstimeeFcfa: 300 });
    expect(tableau).toMatchObject({ objectifFcfa: 2000, pourcentageObjectif: 12 });
    expect(
      Object.fromEntries(tableau.parEtape.map((e) => [e.etape, e.nombre])),
    ).toMatchObject({ CONFIRME: 2, REFUSE: 1, IDENTIFIE: 0 });
    expect(tableau.relancesDues).toHaveLength(1);
    expect(tableau.relancesDues[0].porteur?.id).toBe(porteur.id);
    expect(tableau.contrepartiesEnRetard).toHaveLength(1);
    expect(tableau.activiteRecente.map((a) => a.genre).sort()).toEqual([
      "ECHANGE",
      "ECHANGE",
      "VERSEMENT_VALIDE",
    ]);
  });

  it("sépare ce qu'ont payé les entreprises non confirmées du reste à encaisser", async () => {
    const { porteur, valideur } = await jeu();
    const enCours = await entreprise({
      creeParId: porteur.id,
      porteurId: porteur.id,
      etape: "EN_NEGOCIATION",
    });
    await versementValide({
      entrepriseId: enCours.id,
      recuSaisiParId: porteur.id,
      valideParId: valideur.id,
      montantAttenduFcfa: 400,
    });
    await seConnecter(porteur);
    await expect(actions.lireTableauSponsoring()).resolves.toMatchObject({
      totaux: {
        promisConfirmesFcfa: 1000,
        encaisseTotalFcfa: 650,
        encaisseConfirmesFcfa: 250,
        resteAEncaisserConfirmesFcfa: 750,
      },
    });
  });

  it("ne donne jamais un reste négatif en cas de trop-perçu", async () => {
    const { porteur, valideur, confirmee } = await jeu();
    await versementValide({
      entrepriseId: confirmee.id,
      recuSaisiParId: porteur.id,
      valideParId: valideur.id,
      montantAttenduFcfa: 2000,
    });
    await seConnecter(porteur);
    await expect(actions.lireTableauSponsoring()).resolves.toMatchObject({
      totaux: {
        promisConfirmesFcfa: 1000,
        encaisseTotalFcfa: 2250,
        encaisseConfirmesFcfa: 2250,
        resteAEncaisserConfirmesFcfa: 0,
        tropPercuConfirmesFcfa: 1250,
      },
    });
  });

  it("ne compense pas le reste d'une entreprise par le trop-perçu d'une autre", async () => {
    const { porteur, valideur } = await jeu();
    const enAvance = await entreprise({ creeParId: porteur.id, etape: "CONFIRME" });
    await engagement({ entrepriseId: enAvance.id, montantPromisFcfa: 500 });
    await versementValide({
      entrepriseId: enAvance.id,
      recuSaisiParId: porteur.id,
      valideParId: valideur.id,
      montantAttenduFcfa: 1300,
    });
    await seConnecter(porteur);
    await expect(actions.lireTableauSponsoring()).resolves.toMatchObject({
      totaux: {
        promisConfirmesFcfa: 1500,
        encaisseConfirmesFcfa: 1550,
        resteAEncaisserConfirmesFcfa: 750,
        tropPercuConfirmesFcfa: 800,
      },
    });
  });

  it("refuse le tableau et l'objectif aux comptes non habilités, sans aucune donnée", async () => {
    await jeu();
    for (const compte of [null, await tresorier(), await sansCommission()]) {
      if (compte) await seConnecter(compte);
      else seDeconnecter();
      for (const resultat of [
        await actions.lireTableauSponsoring(),
        await actions.reglerObjectifSponsoring({ objectifFcfa: 1 }),
      ]) {
        expect(resultat.ok).toBe(false);
        expect(Object.keys(resultat).sort()).toEqual(["erreurs", "ok"]);
      }
    }
  });

  it("réserve l'objectif à un administrateur, qui peut aussi le retirer", async () => {
    const { porteur, valideur } = await jeu();
    await seConnecter(porteur);
    await expect(
      actions.reglerObjectifSponsoring({ objectifFcfa: 500 }),
    ).resolves.toMatchObject({ ok: false });
    expect(await db.reglageSponsoring.count()).toBe(0);
    await seConnecter(valideur);
    await expect(
      actions.reglerObjectifSponsoring({ objectifFcfa: "500" }),
    ).resolves.toMatchObject({ ok: true, objectifFcfa: 500 });
    await expect(actions.reglerObjectifSponsoring({})).resolves.toMatchObject({ ok: false });
    await expect(
      actions.reglerObjectifSponsoring({ objectifFcfa: "" }),
    ).resolves.toMatchObject({ ok: true, objectifFcfa: null });
    await expect(actions.lireTableauSponsoring()).resolves.toMatchObject({
      objectifFcfa: null,
      pourcentageObjectif: null,
    });
  });
});

describe("indicateur agrégé", () => {
  it("ne donne aux autres comptes que deux nombres", async () => {
    const { valideur } = await jeu();
    await seConnecter(await sansCommission());
    const sans = await actions.lireIndicateurSponsoring();
    expect(sans).toEqual({ ok: true, nombreConfirmes: 2, pourcentageObjectif: null });
    await objectifSponsoring(500, valideur.id);
    await seConnecter(await tresorier());
    const avec = await actions.lireIndicateurSponsoring();
    expect(Object.keys(avec).sort()).toEqual(["nombreConfirmes", "ok", "pourcentageObjectif"]);
    expect(avec).toMatchObject({ pourcentageObjectif: 50 });
  });

  it("refuse sans session ou compte désactivé", async () => {
    await jeu();
    await expect(actions.lireIndicateurSponsoring()).resolves.toMatchObject({ ok: false });
    await seConnecter(await sansCommission({ actif: false }));
    await expect(actions.lireIndicateurSponsoring()).resolves.toMatchObject({ ok: false });
    seDeconnecter();
  });
});
