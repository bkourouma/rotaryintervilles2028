import { viderBase } from "./helpers/base";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { retrouverInscription } from "@/server/actions/inscription";
import { detailClub } from "@/server/admin/clubs";
import { detailDossier } from "@/server/admin/dossiers";
import { listerPaiementsAVerifier } from "@/server/admin/paiements";
import { calculerStatistiques } from "@/server/admin/statistiques";
import { definirMailer, mailerConsole, type Courriel } from "@/server/courriels";
import { db } from "@/server/db";
import {
  CONSULTATION_IMPOSSIBLE,
  PAIEMENT_PLUS_EN_ATTENTE,
  PRESTATAIRE_INJOIGNABLE,
  PRESTATAIRE_NON_CONFIGURE,
  reverifierPaiement,
  validerPaiementDeclare,
  refuserPaiementDeclare,
} from "@/server/paiement/comite";
import { oublierJetonsAcces } from "@/server/paiement/prestataires/cinetpay";
import { enregistrerSucces, MOTIF_DECLARATION } from "@/server/paiement/transitions";

// Données fictives. Le faux serveur CinetPay ne fait aucun appel réseau.
const DOSSIER = { reference: "DAL-TEST2345", email: "payeur@example.test" };
const COMPTE = "compte-comite-fictif";
let courriels: Courriel[];
let etat: Record<string, unknown>;
let panne: boolean;

async function fauxCinetPay(url: string | URL | Request) {
  if (panne) throw new TypeError("fetch failed");
  const { pathname } = new URL(String(url));
  if (pathname === "/v1/oauth/login") {
    return Response.json({ access_token: "acces-fictif", expires_in: 300 });
  }
  return Response.json({
    merchant_transaction_id: pathname.split("/").pop(),
    transaction_id: "cp-final",
    ...etat,
  });
}

/** Succès tel que le montrent les SDK publics : sans montant ni devise. */
const reussi = { code: 100, status: "SUCCESS" };
// S'écarte des SDK publics : montant et devise ajoutés pour éprouver la comparaison.
const avecMontant = (amount: unknown, currency = "XOF") => ({ ...reussi, amount, currency });

const succes = (montantFcfa: number | null, devise: string | null = "XOF") => ({
  etat: "REUSSIE" as const,
  montantFcfa,
  devise,
  referencePrestataire: null,
});

let dossierId: string;

beforeEach(async () => {
  await viderBase();
  oublierJetonsAcces();
  courriels = [];
  etat = { status: "PENDING" };
  panne = false;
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
  vi.stubEnv("APP_URL", "https://site.example.test");
  vi.spyOn(console, "error").mockImplementation(() => {});
  ({ id: dossierId } = await db.dossierInscription.create({
    data: {
      reference: DOSSIER.reference,
      type: "INDIVIDUELLE",
      payeurNom: "Essai",
      payeurPrenoms: "Payeur Fictif",
      payeurEmail: DOSSIER.email,
      payeurTelephone: "+33100000000",
      montantTotalFcfa: 70_000,
    },
  }));
});

afterEach(() => {
  definirMailer(mailerConsole);
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const creerPaiement = (surcharges: Record<string, unknown> = {}) =>
  db.paiement.create({
    data: {
      dossierId,
      prestataire: "CINETPAY",
      montantFcfa: 70_000,
      transactionId: `TEST${Math.random().toString(16).slice(2, 12)}`,
      ...surcharges,
    },
  });
const lire = (id: string) => db.paiement.findUniqueOrThrow({ where: { id } });
const statutDossier = async () =>
  (await db.dossierInscription.findUniqueOrThrow({ where: { id: dossierId } })).statut;
const message = (r: { ok: boolean; erreurs?: Record<string, string[]> }) =>
  r.ok ? undefined : r.erreurs?._global?.[0];

describe("montant reçu et motif de vérification", () => {
  it("enregistre le montant annoncé à la confirmation", async () => {
    const { id } = await creerPaiement();
    await enregistrerSucces(id, "CINETPAY", succes(70_000));
    expect(await lire(id)).toMatchObject({
      statut: "CONFIRME",
      montantRecuFcfa: 70_000,
      motifVerification: null,
    });
  });

  it.each([
    ["absent", succes(null)],
    ["illisible", succes(Number.NaN)],
    ["négatif", succes(-5)],
    ["décimal", succes(70_000.5)],
    ["démesuré", succes(5_000_000_000)],
    ["en autre devise", succes(70_000, "GNF")],
  ])("n'enregistre pas un montant %s", async (_cas, annonce) => {
    const { id } = await creerPaiement();
    expect(await enregistrerSucces(id, "CINETPAY", annonce)).toBe("A_VERIFIER");
    const paiement = await lire(id);
    expect(paiement.montantRecuFcfa).toBeNull();
    expect(paiement.motifVerification).toMatch(/^[A-ZÉ].*\.$/);
  });

  it("refuse de valider un sous-paiement et l'expose au comité seulement", async () => {
    const { id } = await creerPaiement();
    await enregistrerSucces(id, "CINETPAY", succes(500));

    const refus = await validerPaiementDeclare(id, COMPTE);
    expect(message(refus)).toMatch(/n'a annoncé que .*ne peut pas être validé/);
    expect((await lire(id)).statut).toBe("A_VERIFIER");

    const attendu = {
      montantFcfa: 70_000,
      montantRecuFcfa: 500,
      motifVerification: expect.stringContaining("au lieu de"),
    };
    const { elements } = await listerPaiementsAVerifier({ page: 1, parPage: 10 });
    expect(elements[0]).toMatchObject({ ...attendu, cible: { montantAttenduFcfa: 70_000 } });
    const detail = await detailDossier(DOSSIER.reference);
    expect(detail?.dossier.paiements[0]).toMatchObject(attendu);
    expect(detail?.dossier.montantTotalFcfa).toBe(70_000);

    const publique = JSON.stringify(await retrouverInscription(DOSSIER));
    expect(publique).not.toContain("motifVerification");
    expect(publique).not.toContain("au lieu de");
    expect(publique).not.toContain("montantRecu");
  });

  it("expose les mêmes champs dans le détail d'un club", async () => {
    const club = await db.inscriptionClub.create({
      data: {
        reference: "CLB-TEST2345",
        nomClub: "Club Fictif",
        ville: "Ville Fictive",
        contactNom: "Essai",
        contactPrenoms: "Contact Fictif",
        contactFonction: "Secrétaire",
        contactEmail: "contact@example.test",
        contactTelephone: "+2250700000003",
        montantFcfa: 200_000,
      },
    });
    const { id } = await creerPaiement({
      dossierId: null,
      inscriptionClubId: club.id,
      montantFcfa: 200_000,
    });
    await enregistrerSucces(id, "CINETPAY", succes(1_000));
    const detail = await detailClub(club.reference);
    expect(detail?.inscription.montantFcfa).toBe(200_000);
    expect(detail?.inscription.paiements[0]).toMatchObject({
      montantRecuFcfa: 1_000,
      motifVerification: expect.any(String),
    });
  });

  it("complète un montant connu tardivement, sans toucher une décision du comité", async () => {
    const { id } = await creerPaiement();
    await enregistrerSucces(id, "CINETPAY", succes(null));
    await enregistrerSucces(id, "CINETPAY", succes(600));
    await enregistrerSucces(id, "CINETPAY", succes(70_000));
    const paiement = await lire(id);
    expect(paiement).toMatchObject({ statut: "A_VERIFIER", montantRecuFcfa: 600 });
    expect(paiement.motifVerification).toContain("ensuite");

    const tranche = await creerPaiement();
    await enregistrerSucces(tranche.id, "CINETPAY", succes(null));
    await refuserPaiementDeclare(tranche.id, COMPTE);
    const avant = await lire(tranche.id);
    await enregistrerSucces(tranche.id, "CINETPAY", succes(70_000));
    expect(await lire(tranche.id)).toEqual(avant);
  });

  it("donne un motif aux déclarations", async () => {
    vi.stubEnv("PAYMENT_PROVIDER", "declare");
    const { declarerPaiement } = await import("@/server/actions/paiement");
    await declarerPaiement({ ...DOSSIER, moyen: "VIREMENT", referenceTransaction: "REF-0001" });
    expect((await db.paiement.findFirstOrThrow()).motifVerification).toBe(MOTIF_DECLARATION);
  });

  it("totalise le montant reçu quand il est connu, sinon le montant demandé", async () => {
    await creerPaiement({ statut: "CONFIRME", montantRecuFcfa: 75_000 });
    await creerPaiement({ statut: "CONFIRME" });
    await creerPaiement({ statut: "A_VERIFIER", montantRecuFcfa: 500 });
    expect(await calculerStatistiques()).toMatchObject({
      totalEncaisseFcfa: 145_000,
      dontEncaisseSurAnnulesFcfa: 0,
    });
    await db.dossierInscription.update({ where: { id: dossierId }, data: { statut: "ANNULE" } });
    expect(await calculerStatistiques()).toMatchObject({
      totalEncaisseFcfa: 145_000,
      dontEncaisseSurAnnulesFcfa: 145_000,
    });
  });
});

describe("revérification par le comité", () => {
  it("confirme une seule fois, avec un seul courriel, sous appels concurrents", async () => {
    const { id } = await creerPaiement();
    etat = avecMontant(70_000); // s'écarte des SDK publics
    const resultats = await Promise.all(
      Array.from({ length: 5 }, () => reverifierPaiement(id, COMPTE)),
    );
    for (const r of resultats.filter((r) => r.ok)) {
      expect(r).toEqual({ ok: true, reference: DOSSIER.reference, statut: "CONFIRME" });
    }
    expect(resultats.some((r) => r.ok)).toBe(true);
    expect(message(await reverifierPaiement(id, COMPTE))).toBe(PAIEMENT_PLUS_EN_ATTENTE);
    expect(await statutDossier()).toBe("PAYE");
    expect(courriels).toHaveLength(1);
    const confirmations = await db.journalAudit.findMany({
      where: { action: "PAIEMENT_CONFIRME" },
    });
    expect(confirmations.map((l) => l.acteur)).toEqual([COMPTE]);
    expect(
      await db.journalAudit.count({ where: { action: "PAIEMENT_REVERIFIE", acteur: COMPTE } }),
    ).toBeGreaterThan(0);
  });

  it("met à vérifier un succès sans montant, comme les SDK publics", async () => {
    const { id } = await creerPaiement();
    etat = reussi;
    expect(await reverifierPaiement(id, COMPTE)).toMatchObject({ statut: "A_VERIFIER" });
    expect(await statutDossier()).toBe("PAIEMENT_A_VERIFIER");
    expect(courriels).toHaveLength(0);
  });

  it.each([
    ["PENDING", "INITIE"],
    ["FAILED", "ECHOUE"],
    ["EXPIRED", "ECHOUE"],
  ])("reporte l'état %s", async (status, statut) => {
    const { id } = await creerPaiement();
    etat = { status };
    expect(await reverifierPaiement(id, COMPTE)).toMatchObject({ ok: true, statut });
  });

  it("répond clairement si le prestataire est injoignable, sans rien changer", async () => {
    const { id } = await creerPaiement();
    panne = true;
    expect(message(await reverifierPaiement(id, COMPTE))).toBe(PRESTATAIRE_INJOIGNABLE);
    expect((await lire(id)).statut).toBe("INITIE");
    expect(await db.journalAudit.count({ where: { action: "PAIEMENT_REVERIFIE" } })).toBe(1);
  });

  it("refuse ce qui ne peut pas être consulté", async () => {
    for (const prestataire of ["SIMULATION", "DECLARE"]) {
      const { id } = await creerPaiement({ prestataire });
      expect(message(await reverifierPaiement(id, COMPTE))).toBe(CONSULTATION_IMPOSSIBLE);
    }
    const { id } = await creerPaiement();
    vi.stubEnv("CINETPAY_API_KEY", "");
    expect(message(await reverifierPaiement(id, COMPTE))).toBe(PRESTATAIRE_NON_CONFIGURE);
    expect((await reverifierPaiement("inconnu", COMPTE)).ok).toBe(false);
    expect((await reverifierPaiement(id, " ")).ok).toBe(false);
  });
});
