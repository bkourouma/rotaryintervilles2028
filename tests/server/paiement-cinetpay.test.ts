import { viderBase } from "./helpers/base";

import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET, HEAD, POST } from "@/app/api/paiement/notification/route";
import { retrouverInscription } from "@/server/actions/inscription";
import { declarerPaiement, demarrerPaiement } from "@/server/actions/paiement";
import { detailDossier } from "@/server/admin/dossiers";
import { definirMailer, mailerConsole, type Courriel } from "@/server/courriels";
import { db } from "@/server/db";
import {
  annulerInscription,
  refuserPaiementDeclare,
  validerPaiementDeclare,
} from "@/server/paiement/comite";
import { oublierJetonsAcces } from "@/server/paiement/prestataires/cinetpay";

// Faux serveur CinetPay : aucun appel réseau réel. Les réponses reprennent la
// forme des exemples des SDK publiés par CinetPay, dont la consultation d'état ne
// montre NI montant NI devise.
const DOSSIER = { reference: "DAL-TEST2345", email: "payeur@example.test" };
const JETON = "jeton-de-notification-fictif";

interface Appel {
  methode: string;
  url: string;
  entetes: Record<string, string>;
  corps: Record<string, unknown> | null;
}
let appels: Appel[];
let courriels: Courriel[];
/** Réponse de `GET /v1/payment/{id}`, complétée par les identifiants. */
let etat: Record<string, unknown>;
let panne: "aucune" | "reseau" | "http500" | "jeton-expire";
let ouvertures: number;

const json = (donnees: unknown, status = 200) => Response.json(donnees, { status });

async function fauxCinetPay(url: string | URL | Request, init: RequestInit = {}) {
  const appel: Appel = {
    methode: init.method ?? "GET",
    url: String(url),
    entetes: init.headers as Record<string, string>,
    corps: init.body ? JSON.parse(String(init.body)) : null,
  };
  appels.push(appel);
  if (panne === "reseau") throw new TypeError("fetch failed");
  const { pathname } = new URL(appel.url);

  if (pathname === "/v1/oauth/login") {
    return json({ code: 200, status: "OK", access_token: "acces-fictif", expires_in: 300 });
  }
  if (panne === "http500") return json({ status: "OPERATION_ERROR" }, 500);
  if (panne === "jeton-expire") {
    panne = "aucune";
    return json({ code: 1003, status: "EXPIRED_TOKEN" }, 401);
  }
  if (pathname === "/v1/payment") {
    ouvertures++;
    return json({
      code: 200,
      status: "OK",
      merchant_transaction_id: appel.corps?.merchant_transaction_id,
      transaction_id: `cp-${ouvertures}`,
      notify_token: JETON,
      payment_token: "jeton-de-paiement-fictif",
      payment_url: `https://secure.example.test/payment/${ouvertures}`,
      details: { code: 2001, status: "INITIATED", message: "", must_be_redirected: true },
    });
  }
  return json({
    merchant_transaction_id: decodeURIComponent(pathname.split("/").pop()!),
    transaction_id: "cp-final",
    ...etat,
  });
}

/** Succès tel que le montrent les SDK publics : sans montant ni devise. */
const reussi = () => ({ code: 100, status: "SUCCESS" });

// S'écarte des SDK publics : montant et devise ajoutés pour éprouver la comparaison.
const reussiAvecMontant = (montant: unknown = "70000", devise: unknown = "XOF") => ({
  ...reussi(),
  amount: montant,
  currency: devise,
});

beforeEach(async () => {
  await viderBase();
  oublierJetonsAcces();
  appels = [];
  courriels = [];
  ouvertures = 0;
  panne = "aucune";
  etat = { code: 2002, status: "PENDING" };
  definirMailer({
    async envoyer(courriel) {
      courriels.push(courriel);
    },
  });
  vi.stubGlobal("fetch", vi.fn(fauxCinetPay));
  vi.stubEnv("PAYMENT_PROVIDER", "cinetpay");
  vi.stubEnv("CINETPAY_API_KEY", "cle-fictive");
  vi.stubEnv("CINETPAY_API_PASSWORD", "mot-fictif");
  vi.stubEnv("CINETPAY_ENVIRONNEMENT", "sandbox");
  vi.stubEnv("CINETPAY_ACCEPTER_SANS_MONTANT", "");
  vi.stubEnv("APP_URL", "https://site.example.test/");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  await db.dossierInscription.create({
    data: {
      reference: DOSSIER.reference,
      type: "INDIVIDUELLE",
      payeurNom: "Essai",
      payeurPrenoms: "Payeur Fictif",
      payeurEmail: DOSSIER.email,
      payeurTelephone: "+33100000000",
      montantTotalFcfa: 70_000,
    },
  });
});

afterEach(() => {
  definirMailer(mailerConsole);
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const lireDossier = () =>
  db.dossierInscription.findUniqueOrThrow({
    where: { reference: DOSSIER.reference },
    include: { paiements: { orderBy: { createdAt: "asc" } } },
  });
const definirTotal = (montantTotalFcfa: number) =>
  db.dossierInscription.update({
    where: { reference: DOSSIER.reference },
    data: { montantTotalFcfa },
  });
const appelsPaiement = () => appels.filter((a) => !a.url.endsWith("/oauth/login"));

async function ouvrir() {
  const resultat = await demarrerPaiement(DOSSIER);
  expect(resultat).toMatchObject({ ok: true, etape: "redirection" });
  const { paiements } = await lireDossier();
  return paiements.at(-1)!;
}

function notifier(transactionId: string, surcharges: Record<string, unknown> = {}) {
  return POST(
    new Request("https://site.example.test/api/paiement/notification", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        notify_token: JETON,
        merchant_transaction_id: transactionId,
        transaction_id: "cp-final",
        ...surcharges,
      }),
    }),
  );
}

describe("ouverture", () => {
  it("transmet le montant de la base et n'expose ni jeton ni empreinte", async () => {
    const resultat = await demarrerPaiement({ ...DOSSIER, montantFcfa: 1 });
    expect(resultat).toEqual({
      ok: true,
      etape: "redirection",
      url: "https://secure.example.test/payment/1",
      reference: DOSSIER.reference,
      montantFcfa: 70_000,
    });

    const [paiement] = (await lireDossier()).paiements;
    expect(paiement.transactionId).toMatch(/^[0-9A-F]{30}$/);
    expect(paiement.urlPaiement).toBe("https://secure.example.test/payment/1");
    const empreinte = createHash("sha256").update(JETON).digest("hex");
    expect(paiement.empreinteJeton).toBe(empreinte);

    // Ni le suivi du payeur ni le détail du comité ne livrent l'empreinte.
    const reponses = JSON.stringify([
      await retrouverInscription(DOSSIER),
      await detailDossier(DOSSIER.reference),
    ]);
    expect(reponses).not.toContain(empreinte);
    expect(reponses).not.toContain("empreinteJeton");
    expect(reponses).not.toContain(JETON);
    const [appel] = appelsPaiement();
    expect(appel.url).toBe("https://api.cinetpay.net/v1/payment");
    expect(appel.entetes.Authorization).toBe("Bearer acces-fictif");
    expect(appel.corps).toMatchObject({
      currency: "XOF",
      amount: 70_000,
      merchant_transaction_id: paiement.transactionId,
      notify_url: "https://site.example.test/api/paiement/notification",
    });
    // Aucun téléphone transmis (facultatif sans paiement direct) : un numéro
    // étranger ne peut ni bloquer l'ouverture ni être réécrit.
    expect(appel.corps).not.toHaveProperty("client_phone_number");
    for (const cle of ["success_url", "failed_url", "notify_url"]) {
      expect(String(appel.corps?.[cle]).length).toBeLessThanOrEqual(120);
    }
  });

  it("reprend le paiement ouvert, y compris si CinetPay ne répond plus", async () => {
    await ouvrir();
    await ouvrir();
    panne = "reseau";
    await ouvrir();
    expect(ouvertures).toBe(1);
    expect(await db.paiement.count()).toBe(1);
  });

  it("n'ouvre qu'une transaction pour des démarrages simultanés", async () => {
    await Promise.all(Array.from({ length: 5 }, () => demarrerPaiement(DOSSIER)));
    expect(ouvertures).toBe(1);
    expect(await db.paiement.count()).toBe(1);
  });

  it("rattrape une notification perdue au lieu de faire payer deux fois", async () => {
    await ouvrir();
    etat = reussiAvecMontant(); // s'écarte des SDK publics
    expect(await demarrerPaiement(DOSSIER)).toMatchObject({ ok: true, etape: "confirme" });
    expect((await lireDossier()).statut).toBe("PAYE");
    expect(ouvertures).toBe(1);
    expect(courriels).toHaveLength(1);
  });

  it.each(["FAILED", "EXPIRED"])("ouvre un nouveau paiement après %s", async (status) => {
    await ouvrir();
    etat = { status };
    await ouvrir();
    expect((await lireDossier()).paiements.map((p) => p.statut)).toEqual(["ECHOUE", "INITIE"]);
  });

  it("marque l'échec d'ouverture et permet de réessayer", async () => {
    panne = "http500";
    expect((await demarrerPaiement(DOSSIER)).ok).toBe(false);
    expect((await lireDossier()).paiements.map((p) => p.statut)).toEqual(["ECHOUE"]);
    panne = "aucune";
    await ouvrir();
  });

  it("renouvelle une seule fois un jeton d'accès expiré", async () => {
    panne = "jeton-expire";
    await ouvrir();
    expect(appels.filter((a) => a.url.endsWith("/oauth/login"))).toHaveLength(2);
  });

  it("ne redirige pas vers un paiement annulé pendant l'ouverture", async () => {
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      if (url.endsWith("/v1/payment")) {
        await db.paiement.updateMany({ data: { statut: "ANNULE" } });
      }
      return fauxCinetPay(url, init);
    });
    expect((await demarrerPaiement(DOSSIER)).ok).toBe(false);
  });

  it("refuse un montant au-delà du plafond, sans appeler CinetPay", async () => {
    await definirTotal(3_000_000);
    const resultat = await demarrerPaiement(DOSSIER);
    expect(resultat).toMatchObject({
      ok: false,
      erreurs: { _global: [expect.stringContaining("virement")] },
    });
    expect(JSON.stringify(resultat)).not.toMatch(/cinet/i);
    expect(appels).toHaveLength(0);
    expect(await db.paiement.count()).toBe(0);
  });

  it("indique dans le suivi que seul le virement convient, puis accepte sa déclaration", async () => {
    await definirTotal(2_500_000);
    expect(await retrouverInscription(DOSSIER)).not.toHaveProperty("virementRequis");

    await definirTotal(2_500_001);
    expect(await retrouverInscription(DOSSIER)).toMatchObject({ virementRequis: true });

    const declaration = await declarerPaiement({
      ...DOSSIER,
      moyen: "VIREMENT",
      referenceTransaction: "REF-PLAFOND",
    });
    expect(declaration).toMatchObject({ ok: true, montantFcfa: 2_500_001 });
    expect((await lireDossier()).statut).toBe("PAIEMENT_A_VERIFIER");
  });

  it("indique aussi le virement pour une inscription de club hors plafond", async () => {
    const acces = { reference: "CLB-TEST2345", email: "contact@example.test" };
    await db.inscriptionClub.create({
      data: {
        reference: acces.reference,
        nomClub: "Club Fictif",
        ville: "Ville Fictive",
        contactNom: "Essai",
        contactPrenoms: "Contact Fictif",
        contactFonction: "Secrétaire",
        contactEmail: acces.email,
        contactTelephone: "+2250700000003",
        montantFcfa: 3_000_000,
      },
    });
    expect(await retrouverInscription(acces)).toMatchObject({ virementRequis: true });
    vi.stubEnv("PAYMENT_PROVIDER", "simulation");
    expect(await retrouverInscription(acces)).not.toHaveProperty("virementRequis");
  });

  it("n'accepte qu'un virement en paiement déclaré", async () => {
    const saisie = { ...DOSSIER, referenceTransaction: "REF-1234" };
    const refus = await declarerPaiement({ ...saisie, moyen: "WAVE" });
    expect(refus).toMatchObject({ ok: false, erreurs: { moyen: [expect.any(String)] } });
    expect((await declarerPaiement({ ...saisie, moyen: "VIREMENT" })).ok).toBe(true);
  });
});

describe("notification", () => {
  it("répond au contrôle GET et HEAD sans rien modifier", () => {
    expect(GET().status).toBe(200);
    expect(HEAD().status).toBe(200);
  });

  it("solde le dossier une fois, même reçue dix fois en parallèle puis rejouée", async () => {
    const { transactionId } = await ouvrir();
    etat = reussiAvecMontant(); // s'écarte des SDK publics
    const reponses = await Promise.all(
      Array.from({ length: 10 }, () => notifier(transactionId)),
    );
    expect(reponses.map((r) => r.status)).toEqual(Array(10).fill(200));
    const avant = await lireDossier();
    expect(avant).toMatchObject({
      statut: "PAYE",
      paiements: [{ statut: "CONFIRME", referencePrestataire: "cp-final" }],
    });

    expect((await notifier(transactionId)).status).toBe(200);
    expect(await lireDossier()).toEqual(avant);
    expect(courriels).toHaveLength(1);
    expect(await db.journalAudit.count({ where: { action: "PAIEMENT_CONFIRME" } })).toBe(1);
  });

  it("accepte aussi un corps de formulaire", async () => {
    const { transactionId } = await ouvrir();
    etat = reussiAvecMontant(); // s'écarte des SDK publics
    const reponse = await POST(
      new Request("https://site.example.test/api/paiement/notification", {
        method: "POST",
        body: new URLSearchParams({
          notify_token: JETON,
          merchant_transaction_id: transactionId,
        }),
      }),
    );
    expect(reponse.status).toBe(200);
    expect((await lireDossier()).statut).toBe("PAYE");
  });

  it("refuse un jeton faux ou absent sans interroger CinetPay", async () => {
    const { transactionId } = await ouvrir();
    etat = reussiAvecMontant(); // s'écarte des SDK publics
    appels = [];
    expect((await notifier(transactionId, { notify_token: "faux" })).status).toBe(401);
    expect((await notifier("INCONNUE")).status).toBe(401);
    expect((await notifier(transactionId, { notify_token: undefined })).status).toBe(400);
    expect((await notifier(transactionId, { notify_token: { a: 1 } })).status).toBe(400);
    expect(appels).toHaveLength(0);
    expect((await lireDossier()).statut).toBe("EN_ATTENTE_PAIEMENT");
  });

  it("refuse un corps illisible ou trop volumineux", async () => {
    const envoyer = (body: string) =>
      POST(new Request("https://site.example.test/n", { method: "POST", body }));
    expect((await envoyer("{")).status).toBe(400);
    expect((await envoyer("null")).status).toBe(400);
    expect((await envoyer("x".repeat(20_001))).status).toBe(413);
  });

  it("ne croit ni le statut ni le montant reçus", async () => {
    const { transactionId } = await ouvrir();
    await notifier(transactionId, { status: "SUCCESS", code: 100, amount: 70_000 });
    expect((await lireDossier()).statut).toBe("EN_ATTENTE_PAIEMENT");

    etat = reussiAvecMontant(); // s'écarte des SDK publics
    await notifier(transactionId, { status: "FAILED", amount: 1 });
    expect((await lireDossier()).statut).toBe("PAYE");
  });

  it.each([
    ["un montant inférieur", reussiAvecMontant("500")],
    ["un montant illisible", reussiAvecMontant("abc")],
    ["une autre devise", reussiAvecMontant("70000", "GNF")],
    ["un montant absent (forme des SDK publics)", reussi()],
  ])("laisse le comité vérifier %s", async (_cas, reponse) => {
    const { transactionId } = await ouvrir();
    etat = reponse;
    await Promise.all([notifier(transactionId), notifier(transactionId)]);
    expect(await lireDossier()).toMatchObject({
      statut: "PAIEMENT_A_VERIFIER",
      paiements: [{ statut: "A_VERIFIER" }],
    });
    expect(courriels).toHaveLength(0);
    expect(
      await db.journalAudit.count({ where: { action: "PAIEMENT_ENCAISSE_A_VERIFIER" } }),
    ).toBe(1);
  });

  it("confirme un montant absent seulement si le réglage l'autorise", async () => {
    vi.stubEnv("CINETPAY_ACCEPTER_SANS_MONTANT", "oui");
    const { transactionId } = await ouvrir();
    etat = reussi();
    await notifier(transactionId);
    expect((await lireDossier()).statut).toBe("PAYE");
  });

  it("enregistre un échec sans bloquer le dossier, puis accepte un succès tardif", async () => {
    const { transactionId } = await ouvrir();
    etat = { code: 2010, status: "FAILED" };
    await notifier(transactionId);
    expect(await lireDossier()).toMatchObject({
      statut: "EN_ATTENTE_PAIEMENT",
      paiements: [{ statut: "ECHOUE" }],
    });
    etat = reussiAvecMontant(); // s'écarte des SDK publics
    await notifier(transactionId);
    expect((await lireDossier()).statut).toBe("PAYE");
  });

  it("demande un nouvel envoi si CinetPay ne répond pas", async () => {
    const { transactionId } = await ouvrir();
    for (const type of ["reseau", "http500"] as const) {
      panne = type;
      expect((await notifier(transactionId)).status).toBe(503);
    }
    expect((await lireDossier()).statut).toBe("EN_ATTENTE_PAIEMENT");
  });

  it("reste traitée après un changement de PAYMENT_PROVIDER", async () => {
    const { transactionId } = await ouvrir();
    vi.stubEnv("PAYMENT_PROVIDER", "declare");
    etat = reussiAvecMontant(); // s'écarte des SDK publics
    expect((await notifier(transactionId)).status).toBe(200);
    expect((await lireDossier()).statut).toBe("PAYE");
  });
});

describe("sommes encaissées sur une inscription qui a changé", () => {
  it("ne solde pas après un changement de formule", async () => {
    const paiement = await ouvrir();
    await definirTotal(95_000);
    await db.paiement.updateMany({ data: { statut: "ANNULE" } });
    etat = reussiAvecMontant(); // s'écarte des SDK publics
    await notifier(paiement.transactionId);
    expect(await lireDossier()).toMatchObject({
      statut: "PAIEMENT_A_VERIFIER",
      paiements: [{ statut: "A_VERIFIER" }],
    });
    expect((await validerPaiementDeclare(paiement.id, "comite-test")).ok).toBe(false);
  });

  it("garde la trace d'un encaissement sur un dossier annulé", async () => {
    const paiement = await ouvrir();
    await annulerInscription(DOSSIER.reference, "comite-test");
    etat = reussiAvecMontant(); // s'écarte des SDK publics
    await notifier(paiement.transactionId);
    expect(await lireDossier()).toMatchObject({
      statut: "ANNULE",
      paiements: [{ statut: "A_VERIFIER" }],
    });
    expect(courriels).toHaveLength(0);
  });

  it("signale un second encaissement sur un dossier déjà payé", async () => {
    const premier = await ouvrir();
    etat = { status: "EXPIRED" };
    const second = await ouvrir();
    etat = reussiAvecMontant(); // s'écarte des SDK publics
    await notifier(second.transactionId);
    await notifier(premier.transactionId);
    expect(await lireDossier()).toMatchObject({
      statut: "PAYE",
      paiements: [{ statut: "A_VERIFIER" }, { statut: "CONFIRME" }],
    });
    expect(courriels).toHaveLength(1);
  });

  it("ne revient pas sur un refus du comité quand la notification est rejouée", async () => {
    const paiement = await ouvrir();
    etat = reussiAvecMontant("500");
    await notifier(paiement.transactionId);
    await refuserPaiementDeclare(paiement.id, "comite-test", "Montant incorrect");
    expect((await notifier(paiement.transactionId)).status).toBe(200);
    expect(await lireDossier()).toMatchObject({
      statut: "EN_ATTENTE_PAIEMENT",
      paiements: [{ statut: "ECHOUE", motifRefus: "Montant incorrect" }],
    });
  });
});
