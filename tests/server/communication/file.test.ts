import { administrateur, compte, seConnecter, viderCommunication } from "./helpers";

import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/communication/file/route";
import {
  creerCampagne,
  lireCampagne,
  listerDestinatairesCampagne,
} from "@/server/communication/actions/campagnes";
import {
  annulerCampagne,
  lancerCampagne,
  reprendreEchecsCampagne,
} from "@/server/communication/actions/envois";
import { POST as planificateur } from "@/app/api/planificateur/route";
import { exporterResultats } from "@/server/communication/campagnes/export";
import { traiterFile, tailleLot } from "@/server/communication/file";
import { definirWhatsApp, ErreurWhatsApp } from "@/server/communication/whatsapp";
import { definirMailer, mailerConsole } from "@/server/courriels";
import { db } from "@/server/db";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const SECRET = randomBytes(32).toString("hex");
const envoyer = vi.fn<(c: { a: string }) => Promise<void>>();
const statutDe = async (id: string) =>
  (await db.campagne.findUniqueOrThrow({ where: { id } })).statut;
const lignesDe = (campagneId: string) =>
  db.destinataireCampagne.findMany({ where: { campagneId }, orderBy: { cle: "asc" } });
const echec = (proprietes: object) => Object.assign(new Error("refus fictif"), proprietes);

beforeEach(async () => {
  await viderCommunication();
  envoyer.mockReset().mockResolvedValue(undefined);
  definirMailer({ envoyer });
  definirWhatsApp(null);
  vi.stubEnv("APP_URL", "https://site.example.test");
  vi.stubEnv("CRON_SECRET", SECRET);
});
afterEach(() => {
  vi.unstubAllEnvs();
  definirWhatsApp(undefined);
});

async function creer(surcharges: Record<string, unknown> = {}) {
  const resultat = await creerCampagne({
    nom: "Campagne fictive",
    canal: "EMAIL",
    categorie: "PRATIQUE",
    objet: "Objet fictif",
    corps: "Bonjour {{prenom}}.",
    cible: { type: "COMITE", selection: "TOUS" },
    ...surcharges,
  });
  if (!resultat.ok) throw new Error(JSON.stringify(resultat.erreurs));
  return resultat.id;
}

/** `n` destinataires au total, campagne lancée ; le premier lot traite au plus `lot`. */
async function lancer(n = 1, surcharges: Record<string, unknown> = {}, lot = "20") {
  vi.stubEnv("COMMUNICATION_TAILLE_LOT", lot);
  const admin = await administrateur();
  for (let i = 1; i < n; i += 1) await compte();
  await seConnecter(admin);
  const id = await creer(surcharges);
  await expect(lancerCampagne({ campagneId: id })).resolves.toMatchObject({ ok: true });
  return { admin, id };
}

const echoir = () => db.destinataireCampagne.updateMany({ data: { prochaineTentativeLe: null } });

describe("file d'envoi", () => {
  it("traite par lots et termine quand la file est vide", async () => {
    const { id } = await lancer(5, {}, "2");
    expect(envoyer).toHaveBeenCalledTimes(2);
    expect(await statutDe(id)).toBe("EN_COURS");
    await expect(traiterFile()).resolves.toMatchObject({ traites: 2, envoyes: 2 });
    await expect(traiterFile()).resolves.toMatchObject({ traites: 1, envoyes: 1 });
    await expect(traiterFile()).resolves.toMatchObject({ traites: 0 });
    expect(envoyer).toHaveBeenCalledTimes(5);
    expect(await statutDe(id)).toBe("TERMINEE");
  });

  it("borne la taille du lot", () => {
    for (const [saisie, attendu] of [["", 20], ["abc", 20], ["0", 1], ["500", 100], ["7", 7]]) {
      vi.stubEnv("COMMUNICATION_TAILLE_LOT", String(saisie));
      expect(tailleLot()).toBe(attendu);
    }
  });

  it("n'envoie jamais deux fois la même ligne entre deux traitements concurrents", async () => {
    await lancer(6, {}, "1");
    vi.stubEnv("COMMUNICATION_TAILLE_LOT", "20");
    await Promise.all([traiterFile(), traiterFile(), traiterFile()]);
    const adresses = envoyer.mock.calls.map(([c]) => c.a);
    expect(adresses).toHaveLength(6);
    expect(new Set(adresses).size).toBe(6);
  });

  it("retente une erreur temporaire, trois fois au plus, avec un délai croissant", async () => {
    envoyer.mockRejectedValue(echec({ responseCode: 451 }));
    const { id } = await lancer();
    const delai = async () => {
      const [ligne] = await lignesDe(id);
      return ligne.prochaineTentativeLe!.getTime() - Date.now();
    };
    const premier = await delai();
    expect(premier).toBeGreaterThan(0);
    await expect(traiterFile()).resolves.toMatchObject({ traites: 0 });
    await echoir();
    await expect(traiterFile()).resolves.toMatchObject({ reportes: 1 });
    expect(await delai()).toBeGreaterThan(premier);
    await echoir();
    await expect(traiterFile()).resolves.toMatchObject({ echecs: 1 });
    expect(envoyer).toHaveBeenCalledTimes(3);
    expect((await lignesDe(id))[0]).toMatchObject({
      statut: "ECHEC",
      tentatives: 3,
      erreur: "SMTP_451",
    });
    expect(await statutDe(id)).toBe("TERMINEE");
  });

  it("ne retente pas un refus définitif, puis reprend les échecs sur demande", async () => {
    envoyer.mockRejectedValueOnce(echec({ responseCode: 550 }));
    const { id } = await lancer();
    expect((await lignesDe(id))[0]).toMatchObject({ statut: "ECHEC", erreur: "SMTP_550" });
    await expect(reprendreEchecsCampagne({ campagneId: id })).resolves.toEqual({
      ok: true,
      repris: 1,
    });
    expect(await statutDe(id)).toBe("EN_COURS");
    await traiterFile();
    expect((await lignesDe(id))[0]).toMatchObject({ statut: "ENVOYE", erreur: null });
    await expect(reprendreEchecsCampagne({ campagneId: id })).resolves.toEqual({
      ok: true,
      repris: 0,
    });
    expect(envoyer).toHaveBeenCalledTimes(2);
  });

  it("traite une reprise au passage suivant du planificateur", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    envoyer.mockRejectedValueOnce(echec({ responseCode: 550 }));
    const { id } = await lancer();
    await reprendreEchecsCampagne({ campagneId: id });
    const reponse = await planificateur(
      new Request("http://localhost/api/planificateur", {
        method: "POST",
        headers: { authorization: `Bearer ${SECRET}` },
      }),
    );
    expect(reponse.status).toBe(200);
    expect((await lignesDe(id))[0].statut).toBe("ENVOYE");
    expect(await statutDe(id)).toBe("TERMINEE");
  });

  it("ne renvoie une issue inconnue que sur demande explicite", async () => {
    envoyer.mockRejectedValueOnce(echec({ code: "ETIMEDOUT", timeoutType: "SOCKET_TIMEOUT" }));
    const { id } = await lancer();
    expect((await lignesDe(id))[0]).toMatchObject({
      statut: "ECHEC",
      erreur: "ISSUE_INCONNUE:ETIMEDOUT",
    });
    await expect(reprendreEchecsCampagne({ campagneId: id })).resolves.toMatchObject({
      repris: 0,
    });
    await expect(
      reprendreEchecsCampagne({ campagneId: id, inclureIssuesInconnues: true }),
    ).resolves.toMatchObject({ repris: 1 });
  });

  it("passe une réservation périmée en échec sans la renvoyer", async () => {
    const { id } = await lancer(2, {}, "1");
    envoyer.mockClear();
    await db.destinataireCampagne.updateMany({
      where: { campagneId: id, statut: "EN_ATTENTE" },
      data: { reservation: "abandonnee", reserveeLe: new Date(Date.now() - 11 * 60_000) },
    });
    await expect(traiterFile()).resolves.toMatchObject({ expirees: 1, traites: 0 });
    expect(envoyer).not.toHaveBeenCalled();
    expect((await lignesDe(id)).find((l) => l.statut === "ECHEC")?.erreur).toBe(
      "ISSUE_INCONNUE",
    );
    expect(await statutDe(id)).toBe("TERMINEE");
  });

  it("n'envoie plus rien d'une campagne annulée", async () => {
    const { id } = await lancer(3, {}, "1");
    await db.campagne.update({ where: { id }, data: { statut: "ANNULEE" } });
    await expect(traiterFile()).resolves.toMatchObject({ traites: 0 });
    expect(envoyer).toHaveBeenCalledOnce();
  });

  it("annuler solde les lignes non envoyées et laisse les autres", async () => {
    envoyer.mockRejectedValueOnce(echec({ responseCode: 550 }));
    const { id } = await lancer(3, {}, "2");
    await expect(annulerCampagne({ campagneId: id })).resolves.toEqual({ ok: true });
    const statuts = (await lignesDe(id)).map((l) => l.statut).sort();
    expect(statuts).toEqual(["ANNULE", "ECHEC", "ENVOYE"]);
    await expect(traiterFile()).resolves.toMatchObject({ traites: 0 });
    expect(envoyer).toHaveBeenCalledTimes(2);

    await expect(lireCampagne(id)).resolves.toMatchObject({
      campagne: { parStatut: { ANNULE: 1, ECHEC: 1, ENVOYE: 1 }, statistiques: { total: 3 } },
    });
    await expect(
      listerDestinatairesCampagne({ campagneId: id, statut: "ANNULE" }),
    ).resolves.toMatchObject({ total: 1 });
    expect((await exporterResultats(id)).contenu).toContain("Annulé");
  });

  it.each([
    ["échec temporaire", { responseCode: 451 }, "ANNULE"],
    ["échec définitif", { responseCode: 550 }, "ECHEC"],
    ["envoi réussi", null, "ENVOYE"],
  ])("annulation pendant l'envoi, %s : %s -> %s", async (_cas, erreur, attendu) => {
    const { id } = await lancer(2, {}, "1");
    envoyer.mockClear();
    envoyer.mockImplementationOnce(async () => {
      await expect(annulerCampagne({ campagneId: id })).resolves.toEqual({ ok: true });
      // La ligne réservée n'est pas écrasée par l'annulation.
      expect((await lignesDe(id)).filter((l) => l.statut === "EN_ATTENTE")).toHaveLength(1);
      if (erreur) throw echec(erreur);
    });
    await traiterFile();
    expect((await lignesDe(id)).map((l) => l.statut).sort()).toEqual(
      ["ENVOYE", attendu].sort(),
    );
    await echoir();
    await traiterFile();
    expect(envoyer).toHaveBeenCalledOnce();
  });

  it("réservation périmée d'une campagne annulée : ANNULE, sans renvoi", async () => {
    const { id } = await lancer(2, {}, "1");
    envoyer.mockClear();
    await db.destinataireCampagne.updateMany({
      where: { campagneId: id, statut: "EN_ATTENTE" },
      data: { reservation: "abandonnee", reserveeLe: new Date(Date.now() - 11 * 60_000) },
    });
    await annulerCampagne({ campagneId: id });
    await expect(traiterFile()).resolves.toMatchObject({ expirees: 1, traites: 0 });
    expect((await lignesDe(id)).find((l) => l.statut === "ANNULE")).toMatchObject({
      erreur: "ISSUE_INCONNUE",
      reservation: null,
    });
    // Peut-être partie : comptée comme telle, bien qu'annulée.
    await expect(lireCampagne(id)).resolves.toMatchObject({
      campagne: { parStatut: { ANNULE: 1 }, statistiques: { issuesInconnues: 1 } },
    });
    expect(envoyer).not.toHaveBeenCalled();
  });

  it("écarte un désabonné depuis le figeage (information)", async () => {
    const { id } = await lancer(2, { categorie: "INFORMATION" }, "1");
    expect(envoyer.mock.calls[0][0]).toMatchObject({
      texte: expect.stringContaining("/desabonnement?jeton="),
    });
    envoyer.mockClear();
    await db.contactCommunication.updateMany({ data: { desabonneLe: new Date() } });
    await expect(traiterFile()).resolves.toMatchObject({ ecartes: 1 });
    expect(envoyer).not.toHaveBeenCalled();
    expect((await lignesDe(id)).filter((l) => l.motifEcart === "DESABONNE")).toHaveLength(1);
  });

  it("garde la file en attente en production si le SMTP a disparu", async () => {
    const { id } = await lancer(2, {}, "1");
    definirMailer(mailerConsole);
    vi.stubEnv("NODE_ENV", "production");
    await expect(traiterFile()).resolves.toMatchObject({ traites: 0 });
    expect(await statutDe(id)).toBe("EN_COURS");
  });

  it("envoie par l'API WhatsApp et classe ses erreurs", async () => {
    const envoyerModele = vi
      .fn()
      .mockRejectedValueOnce(new ErreurWhatsApp("DEFINITIVE", "ISSUE_INCONNUE_DELAI"))
      .mockResolvedValue({ identifiant: "wamid.fictif" });
    definirWhatsApp({ envoyerModele });
    const admin = await administrateur();
    const autre = await compte();
    for (const [i, c] of [admin, autre].entries()) {
      await db.profilComite.create({
        data: { compteId: c.id, whatsapp: `+22507000000${10 + i}` },
      });
    }
    await seConnecter(admin);
    const id = await creer({
      canal: "WHATSAPP",
      modeWhatsApp: "API",
      modeleMetaNom: "modele_fictif",
      modeleMetaLangue: "fr",
    });
    await expect(lancerCampagne({ campagneId: id })).resolves.toMatchObject({ ok: true });
    const lignes = await lignesDe(id);
    expect(lignes.map((l) => l.erreur ?? l.identifiantExterne).sort()).toEqual([
      "ISSUE_INCONNUE_DELAI",
      "wamid.fictif",
    ]);
    expect(envoyerModele).toHaveBeenCalledWith(
      expect.objectContaining({ modele: "modele_fictif", parametres: [expect.any(String)] }),
    );
  });
});

const appeler = (jeton?: string) =>
  POST(
    new Request("http://localhost/api/communication/file", {
      method: "POST",
      headers: jeton ? { authorization: `Bearer ${jeton}` } : {},
    }),
  );

describe("route de la file", () => {
  async function planifier() {
    const admin = await administrateur();
    await seConnecter(admin);
    const id = await creer();
    await expect(
      lancerCampagne({ campagneId: id, planifieeLe: "2099-01-01T00:00:00Z" }),
    ).resolves.toMatchObject({ ok: true });
    await db.campagne.update({ where: { id }, data: { planifieeLe: new Date(Date.now() - 1000) } });
    return { admin, id };
  }

  it("refuse un jeton absent, faux ou un secret trop court", async () => {
    const { id } = await planifier();
    for (const jeton of [undefined, "faux", `${SECRET}x`]) {
      expect((await appeler(jeton)).status).toBe(401);
    }
    vi.stubEnv("CRON_SECRET", "court");
    expect((await appeler("court")).status).toBe(401);
    expect(await statutDe(id)).toBe("PLANIFIEE");
    expect(envoyer).not.toHaveBeenCalled();
  });

  it("lance une planifiée échue une seule fois, avec l'audience du moment", async () => {
    const { id } = await planifier();
    await compte();
    const reponse = await appeler(SECRET);
    await expect(reponse.json()).resolves.toEqual({
      ok: true,
      lancees: 1,
      annulees: 0,
      traites: 2,
      envoyes: 2,
      reportes: 0,
      echecs: 0,
      ecartes: 0,
      expirees: 0,
    });
    expect(await statutDe(id)).toBe("TERMINEE");
    await expect((await appeler(SECRET)).json()).resolves.toMatchObject({ lancees: 0, traites: 0 });
    expect(envoyer).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["désactivé", { actif: false }],
    ["sans le droit", { role: "MEMBRE" as const }],
  ])("annule la planifiée d'un auteur %s", async (_cas, data) => {
    const { admin, id } = await planifier();
    await db.compteComite.update({ where: { id: admin.id }, data });
    await expect((await appeler(SECRET)).json()).resolves.toMatchObject({ annulees: 1 });
    expect(await db.campagne.findUniqueOrThrow({ where: { id } })).toMatchObject({
      statut: "ANNULEE",
      motifAnnulation: expect.stringContaining("auteur"),
    });
    expect(envoyer).not.toHaveBeenCalled();
  });

  it("annule une planifiée devenue impossible, avec son motif", async () => {
    const { id } = await planifier();
    await db.campagne.update({ where: { id }, data: { corps: "[à compléter]" } });
    await expect((await appeler(SECRET)).json()).resolves.toMatchObject({ annulees: 1 });
    expect(await db.destinataireCampagne.count()).toBe(0);
    expect(await statutDe(id)).toBe("ANNULEE");
  });
});
