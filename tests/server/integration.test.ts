import {
  club,
  compteComite,
  dossier,
  MOT_DE_PASSE_TEST,
  participant,
  viderBase,
} from "./helpers/base";

import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as admin from "@/server/actions/admin";
import { nomsDuComite } from "@/server/actions/comptes";
import { creerInscriptionClub } from "@/server/actions/club";
import {
  changerFormule,
  creerDossier,
  retrouverInscription,
} from "@/server/actions/inscription";
import {
  confirmerPaiementSimule,
  declarerPaiement,
  demarrerPaiement,
} from "@/server/actions/paiement";
import { connecterComite, deconnecterComite } from "@/server/actions/session";
import { GET as exporter } from "@/app/api/admin/export/route";
import { definirMailer, mailerConsole, type Courriel } from "@/server/courriels";
import { db } from "@/server/db";
import { REFUS_CHANGEMENT } from "@/server/inscriptions/formule";
import { INSCRIPTION_DEJA_PAYEE } from "@/server/paiement/transitions";
import { COTISATION_CLUB_FCFA, tarifDeFormule } from "@/server/tarifs";

// Parcours de bout en bout avec les vrais modules : seuls Next (cookies,
// en-têtes, revalidation) et l'envoi des courriels sont simulés.
const navigateur = vi.hoisted(() => ({ cookies: new Map<string, string>() }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = navigateur.cookies.get(name);
      return value === undefined ? undefined : { name, value };
    },
    set: (name: string, value: string, options: { maxAge?: number }) => {
      if (options.maxAge === 0) navigateur.cookies.delete(name);
      else navigateur.cookies.set(name, value);
    },
  }),
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.20" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

let courriels: Courriel[];

beforeEach(async () => {
  await viderBase();
  navigateur.cookies.clear();
  courriels = [];
  definirMailer({
    async envoyer(courriel) {
      courriels.push(courriel);
    },
  });
  vi.stubEnv("SESSION_SECRET", randomBytes(32).toString("hex"));
  vi.stubEnv("PAYMENT_PROVIDER", "simulation");
});

afterEach(() => {
  definirMailer(mailerConsole);
  vi.unstubAllEnvs();
});

type Reponse = { ok: true } | { ok: false; erreurs: Record<string, string[]> };

/** Fait échouer le test avec les erreurs reçues si l'action a été refusée. */
function reussite<T extends Reponse>(resultat: T): Extract<T, { ok: true }> {
  if (!resultat.ok) throw new Error(JSON.stringify(resultat.erreurs));
  return resultat as Extract<T, { ok: true }>;
}

function refus(resultat: Reponse): string {
  if (resultat.ok) throw new Error("un refus était attendu");
  return Object.values(resultat.erreurs).flat().join(" ");
}

const confirmationsPaiement = () =>
  courriels.filter((c) => c.sujet.startsWith("Paiement confirmé"));

async function creerGroupe() {
  const saisie = dossier({
    type: "GROUPE",
    participants: [
      participant({ formule: "SIMPLE" }),
      participant({ prenoms: "Second Fictif", email: "second@example.test" }),
    ],
  });
  const { reference, montantTotalFcfa } = reussite(await creerDossier(saisie));
  return {
    acces: { reference, email: saisie.payeur.email },
    montantTotalFcfa,
  };
}

type Acces = { reference: string; email: string };

async function suivre(acces: Acces) {
  return reussite(await retrouverInscription(acces));
}

async function suivreDossier(acces: Acces) {
  const vue = await suivre(acces);
  if (vue.genre !== "dossier") throw new Error("dossier attendu");
  return vue;
}

/** Démarre un paiement simulé et renvoie l'identifiant porté par l'adresse. */
async function demarrerSimulation(acces: Acces): Promise<string> {
  const resultat = reussite(await demarrerPaiement(acces));
  if (resultat.etape !== "redirection") throw new Error(resultat.etape);
  return new URL(resultat.url, "http://localhost").searchParams.get("ref")!;
}

const declarer = (acces: Acces, referenceTransaction: string) =>
  declarerPaiement({ ...acces, moyen: "VIREMENT", referenceTransaction });

/** Ouvre la session d'un compte neuf et renvoie son identifiant. */
async function connecter(): Promise<string> {
  const { id, email } = await compteComite({ nom: "Compte Fictif Un" });
  reussite(await connecterComite({ email, motDePasse: MOT_DE_PASSE_TEST }));
  return id;
}

async function aVerifier() {
  return reussite(await admin.listerPaiementsAVerifier()).elements;
}

const exportCsv = (type: "participants" | "clubs") =>
  exporter(new Request(`http://localhost/api/admin/export?type=${type}`));

describe("paiement en ligne simulé", () => {
  it("solde un dossier de groupe avec un seul courriel, puis fige la formule", async () => {
    const { acces, montantTotalFcfa } = await creerGroupe();
    expect(montantTotalFcfa).toBe(
      tarifDeFormule("SIMPLE") + tarifDeFormule("PACK_GALA"),
    );

    const ref = await demarrerSimulation(acces);
    expect(reussite(await confirmerPaiementSimule(ref)).statut).toBe("CONFIRME");
    expect(reussite(await confirmerPaiementSimule(ref)).statut).toBe("CONFIRME");

    const vue = await suivreDossier(acces);
    expect(vue.statut).toBe("PAYE");
    expect(vue.paiements).toHaveLength(1);
    expect(confirmationsPaiement()).toHaveLength(1);
    expect(confirmationsPaiement()[0].a).toBe(acces.email);

    const changement = await changerFormule({
      ...acces,
      participantId: vue.participants[0].id,
      formule: "PACK_DEJEUNERS",
    });
    expect(refus(changement)).toBe(REFUS_CHANGEMENT.PAYE);
    expect((await suivreDossier(acces)).montantTotalFcfa).toBe(montantTotalFcfa);
  });

  it("ne solde pas le dossier sur un succès tardif et le signale au comité", async () => {
    const { acces, montantTotalFcfa } = await creerGroupe();
    const ancien = await demarrerSimulation(acces);

    const vue = await suivreDossier(acces);
    const simple = vue.participants.find((p) => p.formule === "SIMPLE")!;
    const nouveauTotal = tarifDeFormule("PACK_GALA") * 2;
    expect(nouveauTotal).toBeGreaterThan(montantTotalFcfa);
    const modifie = reussite(
      await changerFormule({ ...acces, participantId: simple.id, formule: "PACK_GALA" }),
    );
    expect(modifie.montantTotalFcfa).toBe(nouveauTotal);
    expect((await suivreDossier(acces)).paiements.map((p) => p.statut)).toEqual([
      "ANNULE",
    ]);

    expect(reussite(await confirmerPaiementSimule(ancien)).statut).toBe("A_VERIFIER");
    expect((await suivreDossier(acces)).statut).toBe("PAIEMENT_A_VERIFIER");
    expect(confirmationsPaiement()).toEqual([]);

    await connecter();
    const [ligne, ...autres] = await aVerifier();
    expect(autres).toEqual([]);
    expect(ligne.montantFcfa).toBe(montantTotalFcfa);
    expect(ligne.cible).toMatchObject({
      reference: acces.reference,
      montantAttenduFcfa: nouveauTotal,
    });
    // La somme encaissée ne couvre plus le total : pas de validation possible.
    expect(refus(await admin.validerPaiement(ligne.id))).toMatch(/ne couvre pas/);
    expect((await suivreDossier(acces)).statut).toBe("PAIEMENT_A_VERIFIER");
    expect(confirmationsPaiement()).toEqual([]);
  });
});

describe("paiement déclaré et comité", () => {
  beforeEach(() => {
    vi.stubEnv("PAYMENT_PROVIDER", "declare");
  });

  it("réserve les décisions au comité connecté, jusqu'à l'export", async () => {
    const { acces, montantTotalFcfa } = await creerGroupe();
    expect(reussite(await demarrerPaiement(acces)).etape).toBe("declaration");
    reussite(await declarer(acces, "VIR 0001"));
    const { id } = await db.paiement.findFirstOrThrow();

    // Toutes les actions exportées, pour qu'une nouvelle soit couverte aussi.
    const actions = Object.entries(admin) as [
      string,
      (...args: unknown[]) => Promise<Reponse>,
    ][];
    expect(actions.length).toBeGreaterThanOrEqual(12);
    for (const [nom, action] of actions) {
      const argument = /Paiement$/.test(nom) ? id : acces.reference;
      expect(refus(await action(argument)), nom).toBe("Accès refusé.");
    }
    expect((await exportCsv("participants")).status).toBe(401);
    expect((await suivreDossier(acces)).statut).toBe("PAIEMENT_A_VERIFIER");

    const compteId = await connecter();
    const [ligne] = await aVerifier();
    expect(ligne).toMatchObject({ id, referenceDeclaree: "VIR 0001" });
    expect(reussite(await admin.validerPaiement(ligne.id)).reference).toBe(
      acces.reference,
    );

    expect((await suivreDossier(acces)).statut).toBe("PAYE");
    expect(await aVerifier()).toEqual([]);
    expect(confirmationsPaiement()).toHaveLength(1);
    expect(reussite(await admin.statistiques()).totalEncaisseFcfa).toBe(
      montantTotalFcfa,
    );
    const detail = reussite(await admin.detailDossier(acces.reference));
    expect(detail.dossier.paiements[0].validePar).toBe(compteId);
    const { noms } = reussite(await nomsDuComite());
    expect(noms[detail.dossier.paiements[0].validePar!]).toBe("Compte Fictif Un");
    // Le payeur n'est pas un compte ; la décision porte le nom de son auteur.
    expect(detail.journal.at(0)?.acteurNom).toBeNull();
    expect(detail.journal.filter((l) => l.acteur === compteId)).toEqual([
      expect.objectContaining({ acteurNom: "Compte Fictif Un" }),
    ]);
    expect(detail.dossier.paiements[0]).not.toHaveProperty("urlPaiement");
    expect(detail.dossier.paiements[0]).not.toHaveProperty("empreinteJeton");

    const reponse = await exportCsv("participants");
    expect(reponse.status).toBe(200);
    expect(await reponse.text()).toContain(acces.reference);
    expect(
      await db.journalAudit.findFirst({ where: { action: "EXPORT_CSV" } }),
    ).toMatchObject({ acteur: compteId });

    reussite(await deconnecterComite());
    expect((await exportCsv("participants")).status).toBe(401);
    expect(refus(await admin.statistiques())).toBe("Accès refusé.");
  });

  it("accepte une nouvelle déclaration de club après un refus", async () => {
    const saisie = club();
    const { reference } = reussite(await creerInscriptionClub(saisie));
    const acces = { reference, email: saisie.contact.email };

    reussite(await declarer(acces, "VIR 0002"));
    await connecter();
    const [premier] = await aVerifier();
    reussite(await admin.refuserPaiement(premier.id, "Virement introuvable."));

    const refusee = await suivre(acces);
    expect(refusee.statut).toBe("EN_ATTENTE_PAIEMENT");
    expect(refusee.paiements[0]).toMatchObject({
      statut: "ECHOUE",
      motifRefus: "Virement introuvable.",
    });
    expect(confirmationsPaiement()).toEqual([]);

    reussite(await declarer(acces, "VIR 0003"));
    const [second] = await aVerifier();
    expect(second.id).not.toBe(premier.id);
    reussite(await admin.validerPaiement(second.id));

    expect((await suivre(acces)).statut).toBe("PAYE");
    expect(confirmationsPaiement()).toHaveLength(1);
    expect(reussite(await admin.statistiques()).totalEncaisseFcfa).toBe(
      COTISATION_CLUB_FCFA,
    );
    expect(refus(await admin.annulerParReference(reference))).toBe(
      INSCRIPTION_DEJA_PAYEE,
    );
    expect((await suivre(acces)).statut).toBe("PAYE");

    const reponse = await exportCsv("clubs");
    expect(reponse.status).toBe(200);
    expect(await reponse.text()).toContain(reference);
    const detail = reussite(await admin.detailInscriptionClub(reference));
    expect(detail.inscription.paiements).toHaveLength(2);
    expect(detail.inscription.paiements[0]).not.toHaveProperty("empreinteJeton");
  });
});
