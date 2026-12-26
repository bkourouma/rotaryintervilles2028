import { viderBase } from "./helpers/base";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/paiement/notification/route";
import { declarerPaiement, demarrerPaiement } from "@/server/actions/paiement";
import {
  definirMailer,
  mailerConsole,
  type Courriel,
} from "@/server/courriels";
import { db } from "@/server/db";
import { reverifierPaiement } from "@/server/paiement/comite";
import { choisirPrestataire } from "@/server/paiement/configuration";
import {
  interpreterEtat,
  lireNotification,
  telephoneLocal,
  VALIDITE_LIEN_MS,
} from "@/server/paiement/prestataires/paysecurehub";

// Faux serveur du prestataire : aucun appel réseau réel, données fictives. Les
// réponses reprennent la forme des exemples de son guide d'intégration.
const DOSSIER = { reference: "DAL-TEST2345", email: "payeur@example.test" };
const API = "https://rest-airtime.paysecurehub.com";

interface Appel {
  url: string;
  entetes: Record<string, string>;
  corps: Record<string, unknown>;
}
let appels: Appel[];
let courriels: Courriel[];
/** Réponse de la consultation d'état, complétée par notre identifiant. */
let etat: Record<string, unknown>;
let panne: "aucune" | "reseau" | "refus-ouverture" | "identifiants";
let ouvertures: number;

const json = (donnees: unknown, status = 200) =>
  Response.json(donnees, { status });

async function fauxPrestataire(
  url: string | URL | Request,
  init: RequestInit = {},
) {
  const appel: Appel = {
    url: String(url),
    entetes: init.headers as Record<string, string>,
    corps: JSON.parse(String(init.body)),
  };
  appels.push(appel);
  if (panne === "reseau") throw new TypeError("fetch failed");
  if (panne === "identifiants")
    return json({ code: 401, message: "unauthorized" }, 401);

  if (appel.url === `${API}/api/payhub-ws/build-away`) {
    if (panne === "refus-ouverture")
      return json({ code: 500, message: "erreur" });
    ouvertures++;
    return json({
      tokens: "jeton-fictif",
      url: `https://payx.example.test/payment/${ouvertures}`,
      code: 200,
      message: "success",
    });
  }
  return json({ providerId: appel.corps.codePaiement, ...etat });
}

const enCours = () => ({ code: 200, payments: { state: "PENDING" } });
const reussi = (montant: unknown = 70_000, devise: unknown = "XOF") => ({
  code: 200,
  message: "success",
  payments: {
    transactionId: "REF-FICTIVE-1",
    amount: montant,
    fees: 0,
    currency: devise,
    state: "SUCCESSFUL",
  },
});
const annule = () => ({
  code: 500,
  message: "transaction echouee",
  payments: { state: "CANCEL", error: "Transaction annulee par le client" },
});

beforeEach(async () => {
  await viderBase();
  appels = [];
  courriels = [];
  ouvertures = 0;
  panne = "aucune";
  etat = enCours();
  definirMailer({
    async envoyer(courriel) {
      courriels.push(courriel);
    },
  });
  vi.stubGlobal("fetch", vi.fn(fauxPrestataire));
  vi.stubEnv("PAYMENT_PROVIDER", "paysecurehub");
  vi.stubEnv("PAYSECUREHUB_API_KEY", "cle-fictive");
  vi.stubEnv("PAYSECUREHUB_MERCHANT_ID", "marchand-fictif");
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
      payeurTelephone: "+2250700000000",
      montantTotalFcfa: 70_000,
    },
  });
});

afterEach(() => {
  definirMailer(mailerConsole);
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const lireDossier = () =>
  db.dossierInscription.findUniqueOrThrow({
    where: { reference: DOSSIER.reference },
    include: { paiements: { orderBy: { createdAt: "asc" } } },
  });

async function ouvrir() {
  const resultat = await demarrerPaiement(DOSSIER);
  expect(resultat).toMatchObject({ ok: true, etape: "redirection" });
  const { paiements } = await lireDossier();
  return paiements.at(-1)!;
}

function notifier(
  corps: Record<string, unknown> | string,
  typeContenu = "application/json",
) {
  return POST(
    new Request("https://site.example.test/api/paiement/notification", {
      method: "POST",
      headers: { "Content-Type": typeContenu },
      body: typeof corps === "string" ? corps : JSON.stringify(corps),
    }),
  );
}

describe("configuration", () => {
  it("n'active le prestataire qu'avec la clé, l'identifiant marchand et l'adresse du site", () => {
    expect(choisirPrestataire()).toBe("PAYSECUREHUB");
    vi.stubEnv("PAYSECUREHUB_MERCHANT_ID", "");
    expect(choisirPrestataire()).toBe("SIMULATION");
    vi.stubEnv("PAYSECUREHUB_MERCHANT_ID", "marchand-fictif");
    vi.stubEnv("APP_URL", "");
    expect(choisirPrestataire()).toBe("SIMULATION");
  });

  it("retombe sur le paiement déclaré en production, jamais sur la simulation", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("PAYSECUREHUB_API_KEY", "");
    expect(choisirPrestataire()).toBe("DECLARE");
  });
});

describe("ouverture", () => {
  it("transmet le montant de la base, les adresses du site et les identifiants en en-têtes", async () => {
    const resultat = await demarrerPaiement({ ...DOSSIER, montantFcfa: 1 });
    expect(resultat).toEqual({
      ok: true,
      etape: "redirection",
      url: "https://payx.example.test/payment/1",
      reference: DOSSIER.reference,
      montantFcfa: 70_000,
    });

    const [paiement] = (await lireDossier()).paiements;
    expect(paiement.prestataire).toBe("PAYSECUREHUB");
    expect(paiement.transactionId).toMatch(/^[0-9A-F]{30}$/);
    expect(paiement.urlPaiement).toBe("https://payx.example.test/payment/1");

    const [appel] = appels;
    expect(appel.url).toBe(`${API}/api/payhub-ws/build-away`);
    expect(appel.entetes).toMatchObject({
      ApiKey: "cle-fictive",
      MerchantId: "marchand-fictif",
    });
    expect(appel.corps).toEqual({
      code_paiement: paiement.transactionId,
      nom_usager: "Essai",
      prenom_usager: "Payeur Fictif",
      telephone: "0700000000",
      email: DOSSIER.email,
      libelle_article: `Inscription ${DOSSIER.reference}`,
      quantite: 1,
      montant: 70_000,
      lib_order: `Inscription ${DOSSIER.reference}`,
      Url_Retour: `https://site.example.test/inscription/paiement/retour?reference=${DOSSIER.reference}`,
      Url_Callback: "https://site.example.test/api/paiement/notification",
    });
  });

  it("n'envoie pas un numéro étranger, que la page de paiement ne saurait pas lire", async () => {
    await db.dossierInscription.update({
      where: { reference: DOSSIER.reference },
      data: { payeurTelephone: "+33100000000" },
    });
    await ouvrir();
    expect(appels[0].corps).not.toHaveProperty("telephone");
    expect(telephoneLocal("00225 07 00 00 00 00")).toBe("0700000000");
    expect(telephoneLocal("0700000000")).toBe("0700000000");
    expect(telephoneLocal("+221700000000")).toBeUndefined();
    expect(telephoneLocal(undefined)).toBeUndefined();
  });

  it.each(["reseau", "refus-ouverture", "identifiants"] as const)(
    "annonce une indisponibilité sans rien encaisser (%s)",
    async (cas) => {
      panne = cas;
      const resultat = await demarrerPaiement(DOSSIER);
      expect(resultat).toMatchObject({ ok: false });
      const { statut, paiements } = await lireDossier();
      expect(statut).toBe("EN_ATTENTE_PAIEMENT");
      expect(paiements.map((p) => p.statut)).toEqual(["ECHOUE"]);
    },
  );

  it("reprend le lien ouvert tant qu'il est valable, puis en ouvre un nouveau", async () => {
    const premier = await ouvrir();
    await ouvrir();
    expect(ouvertures).toBe(1);

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + VALIDITE_LIEN_MS + 60_000);
    const second = await ouvrir();
    expect(ouvertures).toBe(2);
    expect(second.id).not.toBe(premier.id);
    expect(second.urlPaiement).toBe("https://payx.example.test/payment/2");
    const { paiements } = await lireDossier();
    expect(paiements.map((p) => p.statut)).toEqual(["ECHOUE", "INITIE"]);
  });

  it("refuse la déclaration d'un paiement Mobile Money, qui doublerait le paiement en ligne", async () => {
    const resultat = await declarerPaiement({
      ...DOSSIER,
      moyen: "WAVE",
      referenceTransaction: "REF-FICTIVE",
    });
    expect(resultat).toMatchObject({ ok: false });
    expect(await db.paiement.count()).toBe(0);
  });
});

describe("notification", () => {
  it("relit l'état chez le prestataire et solde le dossier, sans croire le corps reçu", async () => {
    const paiement = await ouvrir();
    etat = reussi();
    // Le corps annonce un échec et un autre montant : rien de cela n'est retenu.
    const reponse = await notifier({
      codePaiement: paiement.transactionId,
      montant: 1,
      code: 500,
      cleretour: "Payment failed.",
    });
    expect(reponse.status).toBe(200);

    const consultation = appels.at(-1)!;
    expect(consultation.url).toBe(`${API}/api/airtime/status/transact`);
    expect(consultation.corps).toEqual({
      codePaiement: paiement.transactionId,
    });
    expect(consultation.entetes).toMatchObject({ ApiKey: "cle-fictive" });

    const { statut, paiements } = await lireDossier();
    expect(statut).toBe("PAYE");
    expect(paiements[0]).toMatchObject({
      statut: "CONFIRME",
      montantRecuFcfa: 70_000,
      referencePrestataire: "REF-FICTIVE-1",
    });
    expect(courriels).toHaveLength(1);
  });

  it("ne solde pas sur la seule foi d'une notification de succès", async () => {
    const paiement = await ouvrir();
    const reponse = await notifier({
      codePaiement: paiement.transactionId,
      code: 200,
    });
    expect(reponse.status).toBe(200);
    const { statut, paiements } = await lireDossier();
    expect(statut).toBe("EN_ATTENTE_PAIEMENT");
    expect(paiements[0].statut).toBe("INITIE");
  });

  it("accepte un corps de formulaire et l'ancien nom du champ", async () => {
    const paiement = await ouvrir();
    etat = reussi();
    const reponse = await notifier(
      `code_paiement=${paiement.transactionId}&code=200`,
      "application/x-www-form-urlencoded",
    );
    expect(reponse.status).toBe(200);
    expect((await lireDossier()).statut).toBe("PAYE");
  });

  it("passe « à vérifier » un montant encaissé différent du montant dû", async () => {
    const paiement = await ouvrir();
    etat = reussi(60_000);
    await notifier({ codePaiement: paiement.transactionId });
    const { statut, paiements } = await lireDossier();
    expect(statut).toBe("PAIEMENT_A_VERIFIER");
    expect(paiements[0]).toMatchObject({
      statut: "A_VERIFIER",
      montantRecuFcfa: 60_000,
    });
  });

  it("enregistre un échec, puis rattrape un succès tardif de la même transaction", async () => {
    const paiement = await ouvrir();
    etat = annule();
    await notifier({ codePaiement: paiement.transactionId, code: 500 });
    expect((await lireDossier()).paiements[0].statut).toBe("ECHOUE");

    etat = reussi();
    await notifier({ codePaiement: paiement.transactionId, code: 200 });
    const { statut, paiements } = await lireDossier();
    expect(statut).toBe("PAYE");
    expect(paiements[0].statut).toBe("CONFIRME");
  });

  it("ignore une transaction inconnue et refuse un corps sans identifiant", async () => {
    expect((await notifier({ codePaiement: "INCONNUE" })).status).toBe(200);
    expect((await notifier({ montant: 200 })).status).toBe(400);
    expect((await notifier("")).status).toBe(400);
    expect(appels).toHaveLength(0);
  });

  it("demande une nouvelle notification si le prestataire ne répond pas", async () => {
    const paiement = await ouvrir();
    panne = "reseau";
    expect(
      (await notifier({ codePaiement: paiement.transactionId })).status,
    ).toBe(503);
    panne = "identifiants";
    expect(
      (await notifier({ codePaiement: paiement.transactionId })).status,
    ).toBe(503);
    expect((await lireDossier()).paiements[0].statut).toBe("INITIE");
  });
});

describe("relecture", () => {
  it("rattrape une notification perdue quand le payeur relance le paiement", async () => {
    await ouvrir();
    etat = reussi();
    const resultat = await demarrerPaiement(DOSSIER);
    expect(resultat).toMatchObject({ ok: true, etape: "confirme" });
    expect((await lireDossier()).statut).toBe("PAYE");
    expect(ouvertures).toBe(1);
  });

  it("laisse le comité revérifier un paiement resté sans réponse", async () => {
    const paiement = await ouvrir();
    etat = reussi();
    const suite = await reverifierPaiement(paiement.id, "membre-fictif");
    expect(suite).toMatchObject({
      reference: DOSSIER.reference,
      statut: "CONFIRME",
    });
    expect((await lireDossier()).statut).toBe("PAYE");
  });
});

describe("lecture des réponses", () => {
  const ID = "TRANSACTION-FICTIVE";

  it("ne tient pour réussi qu'un état de succès cohérent", () => {
    expect(interpreterEtat(reussi("70000", null), ID)).toEqual({
      etat: "REUSSIE",
      montantFcfa: 70_000,
      devise: null,
      referencePrestataire: "REF-FICTIVE-1",
    });
    expect(() => interpreterEtat({ ...reussi(), code: 500 }, ID)).toThrow();
    // `code: 200` sans état ne prouve aucun encaissement.
    expect(interpreterEtat({ code: 200, message: "success" }, ID)).toEqual({
      etat: "EN_COURS",
    });
    expect(interpreterEtat({ code: 200, payments: [] }, ID)).toEqual({
      etat: "EN_COURS",
    });
  });

  it.each([
    ["CANCEL", "ECHOUEE"],
    ["FAILED", "ECHOUEE"],
    ["REFUSED", "ECHOUEE"],
    ["PENDDING", "EN_COURS"],
    ["INITIATED", "EN_COURS"],
    ["EXPIRED", "EXPIREE"],
    ["INCONNU", "EN_COURS"],
  ])("lit l'état %s comme %s", (state, attendu) => {
    expect(interpreterEtat({ code: 500, payments: { state } }, ID)).toEqual({
      etat: attendu,
    });
  });

  it("refuse une réponse qui désigne une autre transaction", () => {
    expect(() =>
      interpreterEtat({ providerId: "AUTRE", ...reussi() }, ID),
    ).toThrow();
  });

  it("ne retient d'une notification que notre identifiant", () => {
    expect(lireNotification(JSON.stringify({ codePaiement: " ABC " }))).toBe(
      "ABC",
    );
    expect(lireNotification("codePaiement=ABC&code=200")).toBe("ABC");
    expect(
      lireNotification(JSON.stringify({ codePaiement: "X".repeat(31) })),
    ).toBeNull();
    expect(lireNotification(JSON.stringify(["ABC"]))).toBeNull();
  });
});
