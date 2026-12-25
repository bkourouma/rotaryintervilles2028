import { viderBase } from "./helpers/base";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  confirmerPaiementSimule,
  declarerPaiement,
  demarrerPaiement,
  obtenirPaiementSimule,
  refuserPaiementSimule,
} from "@/server/actions/paiement";
import * as actions from "@/server/actions/paiement";
import { definirMailer, mailerConsole, type Courriel } from "@/server/courriels";
import { db } from "@/server/db";
import {
  annulerInscription,
  refuserPaiementDeclare,
  validerPaiementDeclare,
} from "@/server/paiement/comite";
import { choisirPrestataire } from "@/server/paiement/configuration";
import { SIMULATION_INDISPONIBLE } from "@/server/paiement/parcours";
import {
  INSCRIPTION_DEJA_ANNULEE,
  INSCRIPTION_DEJA_PAYEE,
  PAIEMENT_DEJA_TRAITE,
  REFUS_PAIEMENT,
} from "@/server/paiement/transitions";

const DOSSIER = { reference: "DAL-TEST2345", email: "payeur@example.test" };
const CLUB = { reference: "CLB-TEST2345", email: "contact@example.test" };
const COMITE = "comite-test";
let courriels: Courriel[];

beforeEach(async () => {
  await viderBase();
  courriels = [];
  definirMailer({
    async envoyer(courriel) {
      courriels.push(courriel);
    },
  });
  vi.stubEnv("PAYMENT_PROVIDER", "");
  vi.stubEnv("APP_URL", "http://localhost:3000");
  for (const nom of [
    "CINETPAY_API_KEY",
    "CINETPAY_API_PASSWORD",
    "CINETPAY_ENVIRONNEMENT",
    "CINETPAY_ACCEPTER_SANS_MONTANT",
  ]) {
    vi.stubEnv(nom, "");
  }
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  await db.dossierInscription.create({
    data: {
      reference: DOSSIER.reference,
      type: "INDIVIDUELLE",
      payeurNom: "Essai",
      payeurPrenoms: "Payeur Fictif",
      payeurEmail: DOSSIER.email,
      payeurTelephone: "+2250700000002",
      montantTotalFcfa: 70_000,
    },
  });
  await db.inscriptionClub.create({
    data: {
      reference: CLUB.reference,
      nomClub: "Club Fictif",
      ville: "Ville Fictive",
      contactNom: "Essai",
      contactPrenoms: "Contact Fictif",
      contactFonction: "Secrétaire",
      contactEmail: CLUB.email,
      contactTelephone: "+2250700000003",
      montantFcfa: 200_000,
    },
  });
});

afterEach(() => {
  definirMailer(mailerConsole);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const lireDossier = () =>
  db.dossierInscription.findUniqueOrThrow({
    where: { reference: DOSSIER.reference },
    include: { paiements: { orderBy: { createdAt: "asc" } } },
  });
const lireClub = () =>
  db.inscriptionClub.findUniqueOrThrow({
    where: { reference: CLUB.reference },
    include: { paiements: { orderBy: { createdAt: "asc" } } },
  });
const messages = (resultat: { ok: boolean; erreurs?: Record<string, string[]> }) =>
  resultat.ok ? [] : Object.values(resultat.erreurs ?? {}).flat();

async function demarrerSimulation(cible = DOSSIER): Promise<string> {
  const resultat = await demarrerPaiement(cible);
  if (!resultat.ok || resultat.etape !== "redirection") throw new Error("non redirigé");
  return new URL(resultat.url, "http://localhost").searchParams.get("ref")!;
}

const declaration = { ...DOSSIER, moyen: "ORANGE_MONEY", referenceTransaction: "OM 1234.5678" };

async function declarerEtLire() {
  expect(await declarerPaiement(declaration)).toMatchObject({ ok: true });
  return (await lireDossier()).paiements[0];
}

describe("choix du prestataire", () => {
  it("prend la simulation par défaut en développement et le déclaré en production", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(choisirPrestataire()).toBe("SIMULATION");
    vi.stubEnv("NODE_ENV", "production");
    expect(choisirPrestataire()).toBe("DECLARE");
  });

  it.each(["cinetpay", "inconnu"])("retombe sans planter pour « %s »", (demande) => {
    vi.stubEnv("PAYMENT_PROVIDER", demande);
    vi.stubEnv("NODE_ENV", "development");
    expect(choisirPrestataire()).toBe("SIMULATION");
    vi.stubEnv("NODE_ENV", "production");
    expect(choisirPrestataire()).toBe("DECLARE");
  });

  it("n'active CinetPay en production qu'avec une configuration réelle et complète", () => {
    vi.stubEnv("PAYMENT_PROVIDER", "cinetpay");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("CINETPAY_API_KEY", "cle-fictive");
    vi.stubEnv("CINETPAY_API_PASSWORD", "mot-fictif");
    vi.stubEnv("APP_URL", "https://site.example.test");
    expect(choisirPrestataire()).toBe("DECLARE"); // bac à sable par défaut
    vi.stubEnv("CINETPAY_ENVIRONNEMENT", "production");
    expect(choisirPrestataire()).toBe("CINETPAY");
    vi.stubEnv("APP_URL", "http://site.example.test");
    expect(choisirPrestataire()).toBe("DECLARE");
    vi.stubEnv("APP_URL", "https://site.example.test");
    vi.stubEnv("CINETPAY_API_KEY", "sk_test_fictive");
    expect(choisirPrestataire()).toBe("DECLARE");
  });

  it.each(["production", ""])("refuse toute simulation si NODE_ENV vaut « %s »", async (env) => {
    const ref = await demarrerSimulation();
    vi.stubEnv("PAYMENT_PROVIDER", "simulation");
    vi.stubEnv("NODE_ENV", env);

    expect(choisirPrestataire()).toBe("DECLARE");
    for (const action of [
      obtenirPaiementSimule,
      confirmerPaiementSimule,
      refuserPaiementSimule,
    ]) {
      expect(messages(await action(ref))).toEqual([SIMULATION_INDISPONIBLE]);
    }
    expect(await lireDossier()).toMatchObject({
      statut: "EN_ATTENTE_PAIEMENT",
      paiements: [{ statut: "INITIE" }],
    });
    expect(await demarrerPaiement(DOSSIER)).toMatchObject({ ok: true, etape: "declaration" });
  });

  it("refuse les actions de simulation avec un autre prestataire", async () => {
    const ref = await demarrerSimulation();
    vi.stubEnv("PAYMENT_PROVIDER", "declare");
    expect(messages(await confirmerPaiementSimule(ref))).toEqual([SIMULATION_INDISPONIBLE]);
  });
});

describe("actions publiques", () => {
  it("n'expose que les cinq actions prévues", () => {
    expect(Object.keys(actions).sort()).toEqual([
      "confirmerPaiementSimule",
      "declarerPaiement",
      "demarrerPaiement",
      "obtenirPaiementSimule",
      "refuserPaiementSimule",
    ]);
  });

  it("refuse les entrées invalides et les couples référence / e-mail inconnus", async () => {
    for (const entree of [null, undefined, "x", {}, { reference: 1, email: [] }]) {
      expect((await demarrerPaiement(entree)).ok).toBe(false);
      expect((await declarerPaiement(entree)).ok).toBe(false);
      expect((await confirmerPaiementSimule(entree)).ok).toBe(false);
    }
    const autre = { ...DOSSIER, email: "autre@example.test" };
    expect((await demarrerPaiement(autre)).ok).toBe(false);
    expect((await declarerPaiement({ ...declaration, ...autre })).ok).toBe(false);
    expect(await db.paiement.count()).toBe(0);
  });

  it("ignore un montant ou un statut envoyé par le client", async () => {
    await demarrerPaiement({ ...DOSSIER, montantFcfa: 1, statut: "CONFIRME" });
    vi.stubEnv("PAYMENT_PROVIDER", "declare");
    await declarerPaiement({ ...declaration, montantFcfa: 1, statut: "CONFIRME" });
    const { paiements } = await lireDossier();
    expect(paiements.map((p) => [p.montantFcfa, p.statut])).toEqual([
      [70_000, "INITIE"],
      [70_000, "A_VERIFIER"],
    ]);
  });
});

describe("paiement simulé", () => {
  it("solde le dossier une seule fois, même confirmé en parallèle", async () => {
    const ref = await demarrerSimulation();
    expect(await obtenirPaiementSimule(ref)).toEqual({
      ok: true,
      transactionId: ref,
      reference: DOSSIER.reference,
      montantFcfa: 70_000,
      statut: "INITIE",
    });

    const resultats = await Promise.all(
      Array.from({ length: 5 }, () => confirmerPaiementSimule(ref)),
    );
    for (const r of resultats) expect(r).toMatchObject({ ok: true, statut: "CONFIRME" });

    const dossier = await lireDossier();
    expect(dossier.statut).toBe("PAYE");
    expect(dossier.payeLe).toBeInstanceOf(Date);
    expect(courriels).toHaveLength(1);
    expect(courriels[0].a).toBe(DOSSIER.email);
    expect(await db.journalAudit.count({ where: { action: "PAIEMENT_CONFIRME" } })).toBe(1);
    expect(messages(await demarrerPaiement(DOSSIER))).toEqual([REFUS_PAIEMENT.PAYE]);
    expect(messages(await declarerPaiement(declaration))).toEqual([REFUS_PAIEMENT.PAYE]);
  });

  it("suit le même cycle pour un club", async () => {
    const ref = await demarrerSimulation(CLUB);
    await confirmerPaiementSimule(ref);
    expect(await lireClub()).toMatchObject({
      statut: "PAYE",
      paiements: [{ statut: "CONFIRME", montantFcfa: 200_000 }],
    });
    expect(courriels.map((c) => c.a)).toEqual([CLUB.email]);
  });

  it("laisse le dossier payable après un refus", async () => {
    const ref = await demarrerSimulation();
    expect(await refuserPaiementSimule(ref)).toMatchObject({ ok: true, statut: "ECHOUE" });
    expect((await confirmerPaiementSimule(ref)).ok).toBe(false);
    expect((await lireDossier()).statut).toBe("EN_ATTENTE_PAIEMENT");
    const suivant = await demarrerSimulation();
    expect(suivant).not.toBe(ref);
    await confirmerPaiementSimule(suivant);
    expect((await refuserPaiementSimule(suivant)).ok).toBe(false);
    expect((await lireDossier()).statut).toBe("PAYE");
  });

  it("n'empile pas les paiements initiés", async () => {
    await Promise.all(Array.from({ length: 5 }, () => demarrerPaiement(DOSSIER)));
    const ref = await demarrerSimulation();
    expect(await demarrerSimulation()).toBe(ref);
    expect(await db.paiement.count()).toBe(1);
  });

  it("ouvre un nouveau paiement si le montant a changé", async () => {
    const ancien = await demarrerSimulation();
    await db.dossierInscription.update({
      where: { reference: DOSSIER.reference },
      data: { montantTotalFcfa: 40_000 },
    });
    expect(await demarrerSimulation()).not.toBe(ancien);
    expect((await lireDossier()).paiements.map((p) => [p.montantFcfa, p.statut])).toEqual([
      [70_000, "ANNULE"],
      [40_000, "INITIE"],
    ]);
  });
});

describe("paiement déclaré", () => {
  beforeEach(() => vi.stubEnv("PAYMENT_PROVIDER", "declare"));

  it("attend la vérification puis solde le dossier après validation", async () => {
    expect(await demarrerPaiement(DOSSIER)).toEqual({
      ok: true,
      etape: "declaration",
      reference: DOSSIER.reference,
      montantFcfa: 70_000,
    });
    const paiement = await declarerEtLire();
    expect(paiement).toMatchObject({
      statut: "A_VERIFIER",
      prestataire: "DECLARE",
      moyen: "ORANGE_MONEY",
      referenceDeclaree: "OM 1234.5678",
      montantFcfa: 70_000,
    });
    expect((await lireDossier()).statut).toBe("PAIEMENT_A_VERIFIER");
    expect(courriels).toHaveLength(0);

    const resultats = await Promise.all([
      validerPaiementDeclare(paiement.id, COMITE),
      validerPaiementDeclare(paiement.id, COMITE),
      refuserPaiementDeclare(paiement.id, COMITE),
    ]);
    expect(resultats.filter((r) => r.ok)).toEqual([
      { ok: true, reference: DOSSIER.reference },
    ]);
    expect(resultats.flatMap(messages)).toEqual([PAIEMENT_DEJA_TRAITE, PAIEMENT_DEJA_TRAITE]);
    expect(await lireDossier()).toMatchObject({
      statut: "PAYE",
      paiements: [{ statut: "CONFIRME", validePar: COMITE }],
    });
    expect(courriels).toHaveLength(1);
  });

  it("n'accepte qu'une déclaration à la fois", async () => {
    const resultats = await Promise.all([
      declarerPaiement(declaration),
      declarerPaiement(declaration),
    ]);
    expect(resultats.filter((r) => r.ok)).toHaveLength(1);
    expect(await db.paiement.count()).toBe(1);
  });

  it("rend le dossier payable après un refus motivé", async () => {
    const paiement = await declarerEtLire();
    expect(await refuserPaiementDeclare(paiement.id, COMITE, "Référence inconnue")).toEqual({
      ok: true,
      reference: DOSSIER.reference,
    });
    expect(await lireDossier()).toMatchObject({
      statut: "EN_ATTENTE_PAIEMENT",
      paiements: [{ statut: "ECHOUE", motifRefus: "Référence inconnue", validePar: COMITE }],
    });
    expect(courriels).toHaveLength(0);
    expect((await declarerPaiement(declaration)).ok).toBe(true);
  });

  it("signale au journal une référence déjà déclarée ailleurs", async () => {
    await declarerEtLire();
    await declarerPaiement({ ...declaration, ...CLUB });
    const ligne = await db.journalAudit.findFirstOrThrow({ where: { cible: CLUB.reference } });
    expect(ligne.details).toContain("référence déjà déclarée");
  });

  it("refuse de valider un paiement inférieur au total dû", async () => {
    const paiement = await declarerEtLire();
    await db.dossierInscription.update({
      where: { reference: DOSSIER.reference },
      data: { montantTotalFcfa: 95_000 },
    });
    expect((await validerPaiementDeclare(paiement.id, COMITE)).ok).toBe(false);
    expect(await lireDossier()).toMatchObject({
      statut: "PAIEMENT_A_VERIFIER",
      paiements: [{ statut: "A_VERIFIER" }],
    });
  });

  it("répond proprement pour un paiement inconnu", async () => {
    expect((await validerPaiementDeclare("inconnu", COMITE)).ok).toBe(false);
    expect((await refuserPaiementDeclare("inconnu", COMITE)).ok).toBe(false);
  });
});

describe("annulation", () => {
  it("annule un dossier et ses paiements initiés, une seule fois", async () => {
    await demarrerSimulation();
    expect(await annulerInscription(DOSSIER.reference, COMITE, "Doublon")).toEqual({
      ok: true,
      reference: DOSSIER.reference,
    });
    const dossier = await lireDossier();
    expect(dossier).toMatchObject({ statut: "ANNULE", paiements: [{ statut: "ANNULE" }] });
    expect(dossier.annuleLe).toBeInstanceOf(Date);
    expect(messages(await annulerInscription(DOSSIER.reference, COMITE))).toEqual([
      INSCRIPTION_DEJA_ANNULEE,
    ]);
    expect(messages(await demarrerPaiement(DOSSIER))).toEqual([REFUS_PAIEMENT.ANNULE]);
  });

  it("annule un club, refuse une référence inconnue", async () => {
    expect((await annulerInscription(CLUB.reference, COMITE)).ok).toBe(true);
    expect((await lireClub()).statut).toBe("ANNULE");
    expect((await annulerInscription("DAL-INCONNUE", COMITE)).ok).toBe(false);
  });

  it("refuse d'annuler une inscription payée", async () => {
    await confirmerPaiementSimule(await demarrerSimulation());
    expect(messages(await annulerInscription(DOSSIER.reference, COMITE))).toEqual([
      INSCRIPTION_DEJA_PAYEE,
    ]);
    expect((await lireDossier()).statut).toBe("PAYE");
  });

  it("garde visible un paiement déclaré ; le valider ne ranime pas le dossier", async () => {
    const paiement = await declarerEtLire();
    await annulerInscription(DOSSIER.reference, COMITE);
    expect((await lireDossier()).paiements[0].statut).toBe("A_VERIFIER");

    expect((await validerPaiementDeclare(paiement.id, COMITE)).ok).toBe(true);
    expect(await lireDossier()).toMatchObject({
      statut: "ANNULE",
      paiements: [{ statut: "CONFIRME" }],
    });
    expect(courriels).toHaveLength(0);
  });
});
