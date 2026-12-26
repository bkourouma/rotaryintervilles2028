import { club, dossier, participant, viderBase } from "./helpers/base";

import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { creerInscriptionClub } from "@/server/actions/club";
import {
  changerFormule,
  creerDossier,
  retrouverInscription,
} from "@/server/actions/inscription";
import { definirMailer, mailerConsole, type Courriel } from "@/server/courriels";
import { db } from "@/server/db";
import { ERREUR_INATTENDUE } from "@/server/inscriptions/executer";
import {
  CLUB_SANS_FORMULE,
  PARTICIPANT_INTROUVABLE,
  REFUS_CHANGEMENT,
} from "@/server/inscriptions/formule";
import { INSCRIPTION_INTROUVABLE } from "@/server/inscriptions/recherche";
import { MESSAGE_FORMULE_ROTARACT } from "@/server/validation/inscription";

const EMAIL = "payeur@example.test";
let courriels: Courriel[] = [];

beforeEach(async () => {
  await viderBase();
  courriels = [];
  definirMailer({ envoyer: async (c) => void courriels.push(c) });
});
afterAll(() => definirMailer(mailerConsole));

const groupeMixte = () =>
  dossier({
    type: "GROUPE",
    participants: [
      participant({ formule: "PACK_GALA" }),
      participant({ formule: "PACK_DEJEUNERS" }),
      participant({ formule: "ROTARACT", qualite: "ROTARACTIEN" }),
    ],
  });

async function creer(entree: unknown = groupeMixte()) {
  const resultat = await creerDossier(entree);
  if (!resultat.ok) throw new Error(JSON.stringify(resultat.erreurs));
  const enBase = await db.dossierInscription.findUniqueOrThrow({
    where: { reference: resultat.reference },
    include: { participants: { orderBy: { id: "asc" } } },
  });
  return { ...resultat, id: enBase.id, participants: enBase.participants };
}

function paiement(dossierId: string, statut: "INITIE" | "ECHOUE", transactionId: string) {
  return db.paiement.create({
    data: {
      dossierId,
      statut,
      transactionId,
      prestataire: "SIMULATION",
      montantFcfa: 135_000,
      urlPaiement: "https://paiement.example.test/secret",
      validePar: "comite-fictif",
    },
  });
}

describe("creerDossier", () => {
  it("calcule le total d'une inscription individuelle et envoie le courriel", async () => {
    const d = await creer(dossier());
    expect(d).toMatchObject({
      montantTotalFcfa: 70_000,
      statut: "EN_ATTENTE_PAIEMENT",
    });
    expect(d.reference).toMatch(/^DAL-/);
    expect(courriels).toHaveLength(1);
    expect(courriels[0].a).toBe(EMAIL);
  });

  it("calcule le total d'un groupe mixte", async () => {
    const d = await creer();
    expect(d.montantTotalFcfa).toBe(135_000);
    expect(d.participants.map((p) => p.tarifFcfa)).toEqual([70_000, 40_000, 25_000]);
  });

  it("ignore tout montant ou statut envoyé par le client", async () => {
    const d = await creer({
      ...dossier({ participants: [participant({ tarifFcfa: 1 })] }),
      montantTotalFcfa: 1,
      statut: "PAYE",
    });
    expect(d).toMatchObject({ montantTotalFcfa: 70_000, statut: "EN_ATTENTE_PAIEMENT" });
    expect(d.participants[0].tarifFcfa).toBe(70_000);
  });

  it("réserve la formule ROTARACT aux Rotaractiens", async () => {
    const resultat = await creerDossier(
      dossier({ participants: [participant({ formule: "ROTARACT" })] }),
    );
    expect(resultat).toEqual({
      ok: false,
      erreurs: { "participants.0.formule": [MESSAGE_FORMULE_ROTARACT] },
    });
    expect(await db.dossierInscription.count()).toBe(0);
    expect(courriels).toHaveLength(0);
  });

  it("rend une erreur générale sans journaliser de donnée saisie", async () => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => {});
    const panne = vi
      .spyOn(db.dossierInscription, "create")
      .mockRejectedValueOnce(new Error(`échec pour ${EMAIL}`));
    await expect(creerDossier(dossier())).resolves.toEqual({
      ok: false,
      erreurs: { _global: [ERREUR_INATTENDUE] },
    });
    expect(journal).toHaveBeenCalledOnce();
    expect(String(journal.mock.calls[0])).not.toContain(EMAIL);
    panne.mockRestore();
    journal.mockRestore();
  });
});

describe("creerInscriptionClub", () => {
  it("applique la cotisation fixe et envoie le courriel", async () => {
    const resultat = await creerInscriptionClub({ ...club(), montantFcfa: 1 });
    expect(resultat).toMatchObject({
      ok: true,
      montantFcfa: 200_000,
      statut: "EN_ATTENTE_PAIEMENT",
    });
    expect((await db.inscriptionClub.findFirstOrThrow()).montantFcfa).toBe(200_000);
    expect(courriels.map((c) => c.a)).toEqual(["contact@example.test"]);
  });

  it("rend les erreurs de saisie", async () => {
    const resultat = await creerInscriptionClub({});
    expect(resultat.ok).toBe(false);
    expect(await db.inscriptionClub.count()).toBe(0);
  });
});

describe("retrouverInscription", () => {
  it("rend le dossier avec la bonne adresse, sans champ interne", async () => {
    const d = await creer();
    await paiement(d.id, "ECHOUE", "TX-FICTIVE-1");
    const resultat = await retrouverInscription({
      reference: d.reference.toLowerCase(),
      email: EMAIL.toUpperCase(),
    });
    expect(resultat).toMatchObject({
      ok: true,
      genre: "dossier",
      montantTotalFcfa: 135_000,
      paiements: [{ statut: "ECHOUE", moyen: null, motifRefus: null }],
    });
    if (!resultat.ok || resultat.genre !== "dossier") return;
    expect(resultat.participants.map((p) => p.id)).toEqual(
      d.participants.map((p) => p.id),
    );
    expect(Object.keys(resultat.paiements[0]).sort()).toEqual([
      "date",
      "motifRefus",
      "moyen",
      "referenceDeclaree",
      "statut",
    ]);
  });

  it("rend une inscription de club", async () => {
    const c = await creerInscriptionClub(club());
    if (!c.ok) throw new Error("création impossible");
    await expect(
      retrouverInscription({ reference: c.reference, email: "contact@example.test" }),
    ).resolves.toMatchObject({ ok: true, genre: "club", montantFcfa: 200_000 });
  });

  it("répond de même à une référence inconnue et à une mauvaise adresse", async () => {
    const d = await creer();
    const attendu = { ok: false, erreurs: { _global: [INSCRIPTION_INTROUVABLE] } };
    await expect(
      retrouverInscription({ reference: d.reference, email: "autre@example.test" }),
    ).resolves.toEqual(attendu);
    await expect(
      retrouverInscription({ reference: "DAL-22222222", email: EMAIL }),
    ).resolves.toEqual(attendu);
  });
});

describe("changerFormule", () => {
  it("recalcule le total, annule les paiements initiés et journalise", async () => {
    const d = await creer();
    await paiement(d.id, "INITIE", "TX-FICTIVE-1");
    await paiement(d.id, "ECHOUE", "TX-FICTIVE-2");

    const resultat = await changerFormule({
      reference: d.reference,
      email: EMAIL,
      participantId: d.participants[1].id,
      formule: "SIMPLE",
      montantTotalFcfa: 1,
    });

    expect(resultat).toEqual({
      ok: true,
      reference: d.reference,
      montantTotalFcfa: 120_000,
      statut: "EN_ATTENTE_PAIEMENT",
    });
    await expect(
      db.participant.findUniqueOrThrow({ where: { id: d.participants[1].id } }),
    ).resolves.toMatchObject({ formule: "SIMPLE", tarifFcfa: 25_000 });
    await expect(
      db.dossierInscription.findUniqueOrThrow({ where: { id: d.id } }),
    ).resolves.toMatchObject({ montantTotalFcfa: 120_000 });
    const paiements = await db.paiement.findMany({ orderBy: { transactionId: "asc" } });
    expect(paiements.map((p) => p.statut)).toEqual(["ANNULE", "ECHOUE"]);
    await expect(db.journalAudit.findMany()).resolves.toMatchObject([
      { acteur: "payeur", action: "CHANGEMENT_FORMULE", cible: d.reference },
    ]);
  });

  it("ne touche à rien quand la formule est inchangée", async () => {
    const d = await creer();
    await paiement(d.id, "INITIE", "TX-FICTIVE-1");
    const resultat = await changerFormule({
      reference: d.reference,
      email: EMAIL,
      participantId: d.participants[0].id,
      formule: "PACK_GALA",
    });
    expect(resultat).toMatchObject({ ok: true, montantTotalFcfa: 135_000 });
    expect((await db.paiement.findFirstOrThrow()).statut).toBe("INITIE");
    expect(await db.journalAudit.count()).toBe(0);
  });

  it.each(["PAYE", "PAIEMENT_A_VERIFIER", "ANNULE"] as const)(
    "refuse un dossier %s",
    async (statut) => {
      const d = await creer();
      await paiement(d.id, "INITIE", "TX-FICTIVE-1");
      await db.dossierInscription.update({ where: { id: d.id }, data: { statut } });
      await expect(
        changerFormule({
          reference: d.reference,
          email: EMAIL,
          participantId: d.participants[0].id,
          formule: "SIMPLE",
        }),
      ).resolves.toEqual({
        ok: false,
        erreurs: { _global: [REFUS_CHANGEMENT[statut]] },
      });
      expect((await db.paiement.findFirstOrThrow()).statut).toBe("INITIE");
      await expect(
        db.participant.findUniqueOrThrow({ where: { id: d.participants[0].id } }),
      ).resolves.toMatchObject({ formule: "PACK_GALA" });
    },
  );

  it("refuse un participant d'un autre dossier", async () => {
    const d = await creer();
    const autre = await creer(dossier());
    await expect(
      changerFormule({
        reference: d.reference,
        email: EMAIL,
        participantId: autre.participants[0].id,
        formule: "SIMPLE",
      }),
    ).resolves.toEqual({
      ok: false,
      erreurs: { participantId: [PARTICIPANT_INTROUVABLE] },
    });
    await expect(
      db.participant.findUniqueOrThrow({ where: { id: autre.participants[0].id } }),
    ).resolves.toMatchObject({ formule: "PACK_GALA" });
  });

  it("applique la règle ROTARACT", async () => {
    const d = await creer();
    await expect(
      changerFormule({
        reference: d.reference,
        email: EMAIL,
        participantId: d.participants[0].id,
        formule: "ROTARACT",
      }),
    ).resolves.toEqual({
      ok: false,
      erreurs: { formule: [MESSAGE_FORMULE_ROTARACT] },
    });
  });

  it("refuse une mauvaise adresse et une inscription de club", async () => {
    const d = await creer();
    const demande = { participantId: d.participants[0].id, formule: "SIMPLE" };
    await expect(
      changerFormule({ ...demande, reference: d.reference, email: "autre@example.test" }),
    ).resolves.toEqual({ ok: false, erreurs: { _global: [INSCRIPTION_INTROUVABLE] } });
    const c = await creerInscriptionClub(club());
    if (!c.ok) throw new Error("création impossible");
    await expect(
      changerFormule({
        ...demande,
        reference: c.reference,
        email: "contact@example.test",
      }),
    ).resolves.toEqual({ ok: false, erreurs: { _global: [CLUB_SANS_FORMULE] } });
  });
});
