import { activite, compte, membre, sansCommission, viderProjet } from "./helpers";

import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/projet/rappels/route";
import { definirMailer, mailerConsole, type Courriel } from "@/server/courriels";
import { db } from "@/server/db";
import { ajouterJours } from "@/server/projet/dates";
import { notifier } from "@/server/projet/notifier";
import {
  ECHECS_CONSECUTIFS_MAX,
  executerRappels,
  MAX_TENTATIVES,
} from "@/server/projet/rappels";

// Un mercredi.
const JOUR = "2027-03-10";
const MAINTENANT = new Date(`${JOUR}T08:00:00Z`);
const dans = (jours: number) => ajouterJours(JOUR, jours);

let envoyes: Courriel[] = [];
let panne = false;

beforeEach(async () => {
  await viderProjet();
  envoyes = [];
  panne = false;
  definirMailer({
    async envoyer(c) {
      if (panne) throw Object.assign(new Error(`refus pour ${c.a}`), { code: "ECONNECTION" });
      envoyes.push(c);
    },
  });
});

afterEach(() => {
  definirMailer(mailerConsole);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

async function preparer(echeance: string | null, surcharges: Parameters<typeof membre>[1] = {}) {
  const moi = await membre("transport", surcharges);
  const cree = await activite({ auteurId: moi.id, responsableId: moi.id, echeance });
  return { moi, activite: cree };
}

const sujets = () => envoyes.map((c) => c.sujet);

describe("échéances", () => {
  it.each([
    [8, []],
    [7, ["Échéance dans 7 jours : Activité fictive"]],
    [2, ["Échéance dans 2 jours : Activité fictive"]],
    [1, ["Échéance demain : Activité fictive"]],
    [0, ["Échéance aujourd'hui : Activité fictive"]],
  ])("à %i jour(s), envoie %j", async (jours, attendus) => {
    await preparer(dans(jours));
    const bilan = await executerRappels(MAINTENANT);
    expect(sujets()).toEqual(attendus);
    expect(bilan.notifications.echeanceProche).toBe(attendus.length);
  });

  it("envoie le rappel de 7 jours puis celui de la veille, chacun une fois", async () => {
    await preparer(dans(7));
    for (let jour = 0; jour <= 7; jour += 1) {
      const quand = new Date(`${dans(jour)}T08:00:00Z`);
      await executerRappels(quand);
      await executerRappels(quand);
    }
    expect(sujets()).toEqual([
      "Échéance dans 7 jours : Activité fictive",
      "Échéance demain : Activité fictive",
    ]);
    expect(await db.notification.count()).toBe(2);
  });

  it("n'envoie qu'une fois lors d'appels simultanés", async () => {
    await preparer(dans(1));
    const bilans = await Promise.all([1, 2, 3].map(() => executerRappels(MAINTENANT)));
    expect(envoyes).toHaveLength(1);
    expect(bilans.reduce((n, b) => n + b.courriels.envoyes, 0)).toBe(1);
    expect(await db.envoiRappel.findMany()).toMatchObject([
      { statut: "ENVOYE", tentatives: 1 },
    ]);
  });

  it("ignore une activité close", async () => {
    const moi = await membre("transport");
    for (const statut of ["TERMINEE", "ANNULEE"] as const) {
      await activite({ auteurId: moi.id, responsableId: moi.id, echeance: dans(-1), statut });
    }
    await executerRappels(MAINTENANT);
    expect(envoyes).toHaveLength(0);
    expect(await db.notification.count()).toBe(0);
  });

  it("exclut les comptes désactivés ou sans droit, et respecte la préférence", async () => {
    const muet = await membre("transport", { rappelsCourriel: false });
    const inactif = await membre("transport", { actif: false });
    const etranger = await sansCommission();
    await activite({
      auteurId: muet.id,
      responsableId: muet.id,
      participants: [inactif.id, etranger.id],
      echeance: dans(1),
    });
    const bilan = await executerRappels(MAINTENANT);
    expect(envoyes).toHaveLength(0);
    expect(await db.envoiRappel.count()).toBe(0);
    // La préférence ne coupe que les courriels.
    expect(bilan.notifications.echeanceProche).toBe(1);
  });
});

describe("retards", () => {
  it("notifie et envoie un récapitulatif par compte et par semaine", async () => {
    const { moi, activite: premiere } = await preparer(dans(-2));
    await activite({ auteurId: moi.id, responsableId: moi.id, echeance: dans(-20) });
    const bilan = await executerRappels(MAINTENANT);
    expect(bilan.notifications.enRetard).toBe(2);
    expect(sujets()).toEqual(["Récapitulatif hebdomadaire : 2 activité(s) en retard"]);
    expect(envoyes[0].texte).toContain(premiere.titre);

    // Jusqu'au dimanche : rien de plus. Le lundi suivant : un nouveau récapitulatif.
    await executerRappels(new Date(`${dans(4)}T23:00:00Z`));
    expect(envoyes).toHaveLength(1);
    await executerRappels(new Date(`${dans(5)}T00:00:00Z`));
    expect(envoyes).toHaveLength(2);
  });
});

describe("activité attribuée", () => {
  async function attribuer() {
    const { moi, activite: cree } = await preparer(null);
    await notifier({ type: "ACTIVITE_ATTRIBUEE", activite: cree }, { destinataires: [moi.id] });
    return moi;
  }

  it("envoie à partir de la notification, une seule fois", async () => {
    await attribuer();
    await executerRappels();
    await executerRappels();
    expect(sujets()).toEqual(["Activité attribuée : Activité fictive"]);
  });

  it("n'envoie pas si la notification est lue ou ancienne", async () => {
    await attribuer();
    await executerRappels(new Date(Date.now() + 8 * 86_400_000));
    await db.notification.updateMany({ data: { lueLe: new Date() } });
    await executerRappels();
    expect(envoyes).toHaveLength(0);
  });

  it("n'envoie pas si le compte n'est plus affecté", async () => {
    await attribuer();
    await db.activite.updateMany({ data: { responsableId: null } });
    await executerRappels();
    expect(envoyes).toHaveLength(0);
  });
});

describe("sans SMTP", () => {
  it("notifie sans rien marquer envoyé, puis envoie une fois le transport configuré", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    const transport = envoyes;
    definirMailer(mailerConsole);
    await preparer(dans(1));
    await expect(executerRappels(MAINTENANT)).resolves.toMatchObject({
      notifications: { echeanceProche: 1 },
      courriels: { envoyes: 0, differes: 1 },
      transportConfigure: 0,
    });
    expect(await db.envoiRappel.count()).toBe(0);

    definirMailer({ envoyer: async (c) => void transport.push(c) });
    await expect(executerRappels(MAINTENANT)).resolves.toMatchObject({
      courriels: { envoyes: 1, differes: 0 },
      transportConfigure: 1,
    });
  });
});

describe("échecs", () => {
  it("retente un échec un nombre borné de fois, sans adresse dans le journal", async () => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => {});
    const { moi } = await preparer(dans(1));
    panne = true;
    for (let i = 0; i < MAX_TENTATIVES + 2; i += 1) await executerRappels(MAINTENANT);
    expect(await db.envoiRappel.findMany()).toMatchObject([
      { statut: "ECHEC", tentatives: MAX_TENTATIVES, erreur: "Error ECONNECTION" },
    ]);
    expect(journal).toHaveBeenCalledTimes(MAX_TENTATIVES);
    expect(journal.mock.calls.flat().join(" ")).not.toContain(moi.email);

    panne = false;
    await expect(executerRappels(MAINTENANT)).resolves.toMatchObject({
      courriels: { envoyes: 0, abandonnes: 1 },
    });
  });

  it("envoie à la reprise, une seule fois même en simultané", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await preparer(dans(1));
    panne = true;
    await executerRappels(MAINTENANT);
    panne = false;
    await Promise.all([executerRappels(MAINTENANT), executerRappels(MAINTENANT)]);
    expect(envoyes).toHaveLength(1);
    expect(await db.envoiRappel.findMany()).toMatchObject([
      { statut: "ENVOYE", tentatives: 2, erreur: null },
    ]);
  });

  it("s'arrête après plusieurs échecs d'affilée", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { moi } = await preparer(dans(1));
    for (let i = 0; i < 4; i += 1) {
      await activite({ auteurId: moi.id, responsableId: moi.id, echeance: dans(1) });
    }
    panne = true;
    await expect(executerRappels(MAINTENANT)).resolves.toMatchObject({
      courriels: { echecs: ECHECS_CONSECUTIFS_MAX, differes: 2 },
    });
  });

  it("ne reprend pas une réservation restée sans issue", async () => {
    const { moi, activite: cree } = await preparer(dans(1));
    await db.envoiRappel.create({
      data: {
        cle: `ECHEANCE_DEMAIN:${cree.id}:${dans(1)}:${moi.id}`,
        type: "ECHEANCE_DEMAIN",
        compteId: moi.id,
      },
    });
    await executerRappels(MAINTENANT);
    expect(envoyes).toHaveLength(0);
  });
});

describe("route", () => {
  const secret = randomBytes(32).toString("hex");
  const appeler = (autorisation?: string) =>
    POST(
      new Request("http://localhost/api/projet/rappels", {
        method: "POST",
        headers: autorisation ? { authorization: autorisation } : {},
      }),
    );

  it.each([
    ["sans en-tête", secret, undefined],
    ["avec un autre jeton", secret, `Bearer ${"x".repeat(64)}`],
    ["sans le préfixe Bearer", secret, secret],
    ["quand CRON_SECRET est vide", "", "Bearer "],
    ["quand CRON_SECRET est trop court", "court", "Bearer court"],
  ])("refuse %s", async (_, configure, autorisation) => {
    vi.stubEnv("CRON_SECRET", configure);
    await compte();
    const reponse = await appeler(autorisation);
    expect(reponse.status).toBe(401);
    expect(await db.notification.count()).toBe(0);
  });

  it("répond par des nombres seulement", async () => {
    vi.stubEnv("CRON_SECRET", secret);
    const moi = await membre("transport");
    const hier = ajouterJours(new Date().toISOString().slice(0, 10), -1);
    await activite({ auteurId: moi.id, responsableId: moi.id, echeance: hier });
    const reponse = await appeler(`Bearer ${secret}`);
    expect(reponse.status).toBe(200);
    expect(reponse.headers.get("cache-control")).toBe("no-store");
    expect(await reponse.json()).toEqual({
      ok: true,
      notifications: { echeanceProche: 0, enRetard: 1 },
      courriels: { envoyes: 1, echecs: 0, differes: 0, abandonnes: 0, bloques: 0 },
      transportConfigure: 1,
    });
  });
});
