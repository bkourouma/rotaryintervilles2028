import { club, dossier, participant } from "../helpers/base";
import {
  administrateur,
  habilite,
  responsable,
  sansCommission,
  seConnecter,
  seDeconnecter,
  viderCommunication,
} from "./helpers";

import { randomBytes, randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { creerInscriptionClub } from "@/server/actions/club";
import { creerDossier } from "@/server/actions/inscription";
import { seDesabonner } from "@/server/communication/actions/desabonnement";
import {
  desabonnerContact,
  listerDesinscriptions,
  retablirContact,
} from "@/server/communication/actions/desinscriptions";
import { lienDesabonnement, MESSAGES_DESABONNEMENT } from "@/server/communication/desabonnement";
import { cleContact, contactsDesabonnes } from "@/server/communication/desabonnement/contacts";
import {
  MAX_DESABONNEMENTS,
  reinitialiserDebitDesabonnement,
} from "@/server/communication/desabonnement/debit";
import {
  signerDesabonnement,
  verifierDesabonnement,
} from "@/server/communication/desabonnement/jeton";
import { MOTIF_AVEC_COORDONNEES } from "@/server/communication/validation/desinscriptions";
import { definirMailer, mailerConsole } from "@/server/courriels";
import { db } from "@/server/db";
import { FENETRE_MS } from "@/server/debit";
import { ERREUR_INATTENDUE } from "@/server/inscriptions/executer";
import { DROITS_INSUFFISANTS } from "@/server/projet/droits";
import { CHAMP_OBLIGATOIRE } from "@/server/validation/commun";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const EMAIL = "abonne@example.test";
const NUMERO = "+2250700000041";
const SUCCES = { ok: true, message: MESSAGES_DESABONNEMENT.PRIS_EN_COMPTE };

beforeEach(async () => {
  vi.stubEnv("APP_URL", "https://site.example.test/");
  vi.stubEnv("DESABONNEMENT_SECRET", randomBytes(32).toString("hex"));
  reinitialiserDebitDesabonnement();
  await viderCommunication();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const jetonDe = (lien: string) => new URL(lien).searchParams.get("jeton")!;
const lienEmail = (email: string, client?: Parameters<typeof lienDesabonnement>[2]) =>
  lienDesabonnement("EMAIL", { email, telephone: null }, client);
const viderContacts = async () => {
  await db.contactCommunication.deleteMany();
  await db.journalAudit.deleteMany();
};
const contact = (email = EMAIL) => db.contactCommunication.findUnique({ where: { email } });

describe("lien", () => {
  it("crée le contact une seule fois, sans rien laisser lire de l'adresse", async () => {
    const liens = await Promise.all([
      lienEmail(EMAIL),
      lienEmail("  Abonne@Example.TEST "),
      lienEmail(EMAIL),
    ]);
    expect(new Set(liens).size).toBe(1);
    expect(liens[0]).toMatch(
      /^https:\/\/site\.example\.test\/desabonnement\?jeton=[0-9a-f-]{36}\.[\w-]{43}$/,
    );
    const jeton = jetonDe(liens[0]);
    for (const partie of [jeton, ...jeton.split(".")]) {
      const lisible = partie + Buffer.from(partie, "base64url").toString("latin1");
      expect(lisible.toLowerCase()).not.toMatch(/abonne|example/);
    }
    expect(await db.contactCommunication.count()).toBe(1);
    expect((await contact())?.desabonneLe).toBeNull();
  });

  it("s'utilise dans une transaction", async () => {
    const lien = await db.$transaction((tx) => lienEmail(EMAIL, tx));
    expect(verifierDesabonnement(jetonDe(lien))).toEqual([(await contact())?.id]);
  });

  it("par e-mail, ne vaut que pour l'adresse ; par WhatsApp, pour le numéro et l'adresse", async () => {
    const fiche = { email: EMAIL, telephone: "07 00 00 00 41" };
    await seDesabonner(jetonDe(await lienDesabonnement("EMAIL", fiche)));
    expect(await contactsDesabonnes([EMAIL, NUMERO])).toEqual(new Set([EMAIL]));
    await db.contactCommunication.deleteMany();

    const lien = await lienDesabonnement("WHATSAPP", fiche);
    expect(jetonDe(lien)).not.toMatch(/0700000041|abonne/);
    expect(await lienDesabonnement("WHATSAPP", { ...fiche, telephone: NUMERO })).toBe(lien);
    await seDesabonner(jetonDe(lien));
    expect(await contactsDesabonnes([EMAIL, NUMERO, "autre@example.test"])).toEqual(
      new Set([EMAIL, NUMERO]),
    );
  });

  it("sans adresse, un lien WhatsApp désabonne le numéro", async () => {
    const lien = await lienDesabonnement("WHATSAPP", { email: null, telephone: NUMERO });
    await expect(seDesabonner(jetonDe(lien))).resolves.toEqual(SUCCES);
    expect(await db.contactCommunication.findMany()).toMatchObject([
      { email: null, telephone: NUMERO, desabonneLe: expect.any(Date) },
    ]);
  });

  it("refuse sans adresse de site ou sans secret, sans créer de contact", async () => {
    vi.stubEnv("APP_URL", "");
    await expect(lienEmail(EMAIL)).rejects.toThrow(
      MESSAGES_DESABONNEMENT.SITE_NON_CONFIGURE,
    );
    vi.stubEnv("APP_URL", "https://site.example.test");
    vi.stubEnv("DESABONNEMENT_SECRET", "");
    vi.stubEnv("SESSION_SECRET", "");
    await expect(lienEmail(EMAIL)).rejects.toThrow(
      MESSAGES_DESABONNEMENT.SECRET_NON_CONFIGURE,
    );
    expect(await db.contactCommunication.count()).toBe(0);
  });
});

describe("secret", () => {
  const id = randomUUID();

  it("se replie sur SESSION_SECRET, dont les liens survivent à l'ajout du secret dédié", () => {
    vi.stubEnv("DESABONNEMENT_SECRET", "");
    const ancien = signerDesabonnement(id);
    vi.stubEnv("DESABONNEMENT_SECRET", "trop-court");
    expect(signerDesabonnement(id)).toBe(ancien);
    vi.stubEnv("DESABONNEMENT_SECRET", randomBytes(32).toString("hex"));
    expect(signerDesabonnement(id)).not.toBe(ancien);
    expect(verifierDesabonnement(ancien)).toEqual([id]);
  });

  it("ne dépend plus de SESSION_SECRET une fois renseigné", () => {
    const jeton = signerDesabonnement(id);
    vi.stubEnv("SESSION_SECRET", randomBytes(32).toString("hex"));
    expect(verifierDesabonnement(jeton)).toEqual([id]);
    vi.stubEnv("DESABONNEMENT_SECRET", randomBytes(32).toString("hex"));
    expect(verifierDesabonnement(jeton)).toEqual([]);
  });
});

describe("désabonnement", () => {
  it("désabonne sans session, et garde la première date si le lien resert", async () => {
    seDeconnecter();
    const jeton = jetonDe(await lienEmail(EMAIL));
    await expect(seDesabonner(jeton)).resolves.toEqual(SUCCES);
    const { desabonneLe } = (await contact())!;
    expect(desabonneLe).toBeInstanceOf(Date);
    await expect(seDesabonner(jeton)).resolves.toEqual(SUCCES);
    expect((await contact())?.desabonneLe).toEqual(desabonneLe);
    // Préparer un nouveau message ne réabonne pas.
    await lienEmail(EMAIL);
    expect((await contact())?.desabonneLe).toEqual(desabonneLe);
  });

  it("fonctionne longtemps après l'envoi", async () => {
    const jeton = jetonDe(await lienEmail(EMAIL));
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 3 * 365 * 24 * 3600 * 1000 });
    await seDesabonner(jeton);
    expect((await contact())?.desabonneLe).not.toBeNull();
  });

  it("répond de même à un jeton falsifié, inconnu ou mal formé, sans rien changer", async () => {
    const jeton = jetonDe(await lienEmail(EMAIL));
    const [id, signature] = jeton.split(".");
    const autre = jetonDe(await lienEmail("autre@example.test"));
    const double = jetonDe(
      await lienDesabonnement("WHATSAPP", { email: EMAIL, telephone: NUMERO }),
    ).split(".");
    const falsifies = [
      `${id}.${signature[0] === "A" ? "B" : "A"}${signature.slice(1)}`,
      `${id}.${autre.split(".")[1]}`,
      signerDesabonnement(randomUUID()),
      // Ni ajout, ni retrait, ni échange de contact : la signature les couvre tous.
      `${id}.${double[0]}.${signature}`,
      `${double[0]}.${double[2]}`,
      `${double[1]}.${double[0]}.${double[2]}`,
      `${jeton}x`,
      id,
      EMAIL,
      "",
      null,
      undefined,
      { jeton },
      [jeton],
    ];
    for (const falsifie of falsifies) {
      await expect(seDesabonner(falsifie)).resolves.toEqual(SUCCES);
    }
    expect(await contactsDesabonnes([EMAIL, NUMERO, "autre@example.test"])).toEqual(new Set());
  });

  it("n'annonce pas un succès si aucun secret n'est configuré", async () => {
    const jeton = jetonDe(await lienEmail(EMAIL));
    vi.stubEnv("DESABONNEMENT_SECRET", "");
    vi.stubEnv("SESSION_SECRET", "");
    const journal = vi.spyOn(console, "error").mockImplementation(() => {});
    const echec = { ok: false, erreurs: { _global: [ERREUR_INATTENDUE] } };
    await expect(seDesabonner(jeton)).resolves.toEqual(echec);
    await expect(seDesabonner("faux")).resolves.toEqual(echec);
    expect(journal.mock.calls.flat().join()).not.toContain(jeton);
    journal.mockRestore();
  });

  it("limite le débit, valide ou non, puis rouvre après la fenêtre", async () => {
    const jeton = jetonDe(await lienEmail(EMAIL));
    for (let i = 0; i < MAX_DESABONNEMENTS; i++) await seDesabonner("faux");
    for (const essai of [jeton, "faux"]) {
      await expect(seDesabonner(essai)).resolves.toMatchObject({
        ok: false,
        erreurs: { _global: [expect.stringContaining("Trop de demandes")] },
      });
    }
    expect((await contact())?.desabonneLe).toBeNull();
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + FENETRE_MS });
    await expect(seDesabonner(jeton)).resolves.toEqual(SUCCES);
    expect((await contact())?.desabonneLe).not.toBeNull();
  });
});

describe("liste de désinscription", () => {
  const desabonner = (email: string, desabonneLe: Date | null) =>
    db.contactCommunication.create({ data: { email, desabonneLe } });

  it("retrouve les adresses désabonnées, même parmi un grand nombre", async () => {
    await desabonner("premier@example.test", new Date());
    await desabonner("dernier@example.test", new Date());
    await desabonner("abonne@example.test", null);
    const emails = [
      " Premier@example.test",
      ...Array.from({ length: 1200 }, (_, i) => `inconnu-${i}@example.test`),
      "abonne@example.test",
      "dernier@example.test",
    ];
    expect(await contactsDesabonnes(emails)).toEqual(
      new Set(["premier@example.test", "dernier@example.test"]),
    );
    expect(await contactsDesabonnes([])).toEqual(new Set());
  });

  it("retrouve un numéro sous toutes ses formes, jamais un contact illisible", async () => {
    await db.contactCommunication.create({
      data: { telephone: NUMERO, desabonneLe: new Date() },
    });
    expect(await contactsDesabonnes(["0700000041", null, "", "12", "sans arobase"])).toEqual(
      new Set([NUMERO]),
    );
  });

  it("se consulte par page, pour les habilités et les administrateurs", async () => {
    await db.contactCommunication.create({
      data: { telephone: NUMERO, desabonneLe: new Date("2027-01-01") },
    });
    await desabonner("recent@example.test", new Date("2027-02-01"));
    await desabonner("abonne@example.test", null);
    for (const acteur of [await administrateur(), await habilite()]) {
      await seConnecter(acteur);
      await expect(listerDesinscriptions({ page: 1, parPage: 1 })).resolves.toEqual({
        ok: true,
        elements: [
          { email: "recent@example.test", telephone: null, desabonneLe: new Date("2027-02-01") },
        ],
        total: 2,
        page: 1,
        parPage: 1,
        pages: 2,
      });
      await expect(listerDesinscriptions()).resolves.toMatchObject({
        elements: [{ email: "recent@example.test" }, { email: null, telephone: NUMERO }],
      });
    }
  });

  it("se refuse aux autres comptes et sans session", async () => {
    await seConnecter(await sansCommission());
    await expect(listerDesinscriptions()).resolves.toEqual({
      ok: false,
      erreurs: { _global: [DROITS_INSUFFISANTS] },
    });
    seDeconnecter();
    await expect(listerDesinscriptions()).resolves.toEqual({
      ok: false,
      erreurs: { _global: ["Accès refusé."] },
    });
  });
});

describe("accord donné à l'inscription", () => {
  beforeEach(() => definirMailer({ envoyer: async () => {} }));
  afterEach(() => definirMailer(mailerConsole));

  const accords = async () => {
    const { accordInformation, participants } = await db.dossierInscription.findFirstOrThrow({
      include: { participants: true },
    });
    return [accordInformation, ...participants.map((p) => p.accordInformation)];
  };

  it("vaut « non » quand il n'est pas envoyé", async () => {
    await expect(creerDossier(dossier())).resolves.toMatchObject({ ok: true });
    await expect(creerInscriptionClub(club())).resolves.toMatchObject({ ok: true });
    expect(await accords()).toEqual([false, false]);
    expect((await db.inscriptionClub.findFirstOrThrow()).accordInformation).toBe(false);
  });

  it("est propre au payeur, à chaque participant et au contact du club", async () => {
    const saisie = dossier({ participants: [participant({ accordInformation: "on" })] });
    await expect(creerDossier(saisie)).resolves.toMatchObject({ ok: true });
    expect(await accords()).toEqual([false, true]);

    const contactAccord = { ...club().contact, accordInformation: true };
    await expect(creerInscriptionClub(club({ contact: contactAccord }))).resolves.toMatchObject({
      ok: true,
    });
    expect((await db.inscriptionClub.findFirstOrThrow()).accordInformation).toBe(true);
  });

  it("enregistre celui du payeur sans l'étendre aux participants", async () => {
    const payeur = { ...dossier().payeur, accordInformation: true };
    await expect(creerDossier(dossier({ payeur }))).resolves.toMatchObject({ ok: true });
    expect(await accords()).toEqual([true, false]);
  });

  it("ne lève aucun désabonnement, coché par la personne, un payeur ou un club", async () => {
    const TIERS = { email: "tiers@example.test", telephone: "+2250700000042" };
    const tous = [EMAIL, NUMERO, TIERS.email, TIERS.telephone];
    const desabonneLe = new Date("2027-01-01");
    await db.contactCommunication.createMany({
      data: tous.map((c) => ({ ...cleContact(c), desabonneLe })),
    });
    const elle = { email: " Abonne@Example.test", telephone: "07 00 00 00 41" };
    const accord = { ...dossier().payeur, ...elle, accordInformation: true };
    const saisie = dossier({
      payeur: accord,
      participants: [participant({ ...TIERS, accordInformation: "on" })],
    });
    await expect(creerDossier(saisie)).resolves.toMatchObject({ ok: true });
    await expect(
      creerInscriptionClub(club({ contact: { ...club().contact, ...accord } })),
    ).resolves.toMatchObject({ ok: true });

    // L'accord est enregistré ; les désabonnements, intacts, priment.
    expect(await accords()).toEqual([true, true]);
    expect((await db.inscriptionClub.findFirstOrThrow()).accordInformation).toBe(true);
    const contacts = await db.contactCommunication.findMany();
    expect(contacts.map((c) => c.email ?? c.telephone).sort()).toEqual([...tous].sort());
    for (const c of contacts) expect(c.desabonneLe).toEqual(desabonneLe);
    expect(await db.journalAudit.count()).toBe(0);
  });
});

const refus = (message: string, champ = "_global") => ({
  ok: false,
  erreurs: { [champ]: [message] },
});

describe("désabonner un contact", () => {
  it("vaut pour un habilité et un administrateur, une fois, sans le contact au journal", async () => {
    for (const acteur of [await habilite(), await administrateur()]) {
      await viderContacts();
      await seConnecter(acteur);
      for (const saisie of [" Abonne@Example.TEST ", "07 00 00 00 41"]) {
        await expect(desabonnerContact({ contact: saisie })).resolves.toEqual({ ok: true });
      }
      expect(await contactsDesabonnes([EMAIL, NUMERO])).toEqual(new Set([EMAIL, NUMERO]));
      const avant = await db.contactCommunication.findMany({ orderBy: { createdAt: "asc" } });
      expect(avant).toMatchObject([
        { email: EMAIL, telephone: null },
        { email: null, telephone: NUMERO },
      ]);

      // Déjà fait : ni nouvelle date, ni nouvelle trace.
      await expect(desabonnerContact({ contact: NUMERO })).resolves.toEqual({ ok: true });
      expect(await db.contactCommunication.findMany({ orderBy: { createdAt: "asc" } })).toEqual(
        avant,
      );
      const journal = await db.journalAudit.findMany({ orderBy: { createdAt: "asc" } });
      expect(journal.map(({ acteur, action, cible }) => [acteur, action, cible])).toEqual(
        avant.map(({ id }) => [acteur.id, "CONTACT_DESABONNE", id]),
      );
      expect(JSON.stringify(journal)).not.toMatch(/@|0700000/);
    }
  });

  it("refuse un contact illisible, un MEMBRE, un responsable et l'absence de session", async () => {
    await seConnecter(await administrateur());
    for (const contact of [undefined, null, "", "abc", "12", "abonne@", 5]) {
      await expect(desabonnerContact({ contact })).resolves.toMatchObject({
        ok: false,
        erreurs: { contact: [expect.any(String)] },
      });
    }
    for (const acteur of [await sansCommission(), await responsable("communication-marketing")]) {
      await seConnecter(acteur);
      await expect(desabonnerContact({ contact: EMAIL })).resolves.toEqual(
        refus(DROITS_INSUFFISANTS),
      );
    }
    seDeconnecter();
    await expect(desabonnerContact({ contact: EMAIL })).resolves.toEqual(refus("Accès refusé."));
    expect(await db.contactCommunication.count()).toBe(0);
    expect(await db.journalAudit.count()).toBe(0);
  });
});

describe("rétablir un contact", () => {
  const motif = "Demande reçue de la personne le 12/01/2027 à 14:30.";
  beforeEach(() =>
    db.contactCommunication.createMany({
      data: [EMAIL, NUMERO].map((c) => ({ ...cleContact(c), desabonneLe: new Date() })),
    }),
  );
  const desabonnes = () => contactsDesabonnes([EMAIL, NUMERO]);

  it("un administrateur rétablit ce seul contact, avec son motif au journal", async () => {
    const admin = await administrateur();
    await seConnecter(admin);
    await expect(
      retablirContact({ contact: "Abonne@example.test ", motif: ` ${motif} ` }),
    ).resolves.toEqual({ ok: true });
    expect(await desabonnes()).toEqual(new Set([NUMERO]));
    const journal = await db.journalAudit.findMany();
    expect(journal).toMatchObject([
      {
        acteur: admin.id,
        action: "CONTACT_RETABLI",
        cible: (await contact())!.id,
        details: motif,
        createdAt: expect.any(Date),
      },
    ]);
    expect(JSON.stringify(journal)).not.toMatch(/@|0700000/);

    for (const inconnu of [EMAIL, "jamais-vu@example.test"]) {
      await expect(retablirContact({ contact: inconnu, motif })).resolves.toEqual(
        refus(MESSAGES_DESABONNEMENT.PAS_DESABONNE, "contact"),
      );
    }
    expect(await db.contactCommunication.count()).toBe(2);
    expect(await db.journalAudit.count()).toBe(1);

    await expect(retablirContact({ contact: "0700000041", motif })).resolves.toEqual({ ok: true });
    expect(await desabonnes()).toEqual(new Set());
  });

  it("un ancien lien resservi après un rétablissement désabonne de nouveau", async () => {
    const jeton = jetonDe(await lienEmail(EMAIL));
    await seConnecter(await administrateur());
    await retablirContact({ contact: EMAIL, motif });
    expect(await desabonnes()).toEqual(new Set([NUMERO]));
    await expect(seDesabonner(jeton)).resolves.toEqual(SUCCES);
    expect(await desabonnes()).toEqual(new Set([EMAIL, NUMERO]));
  });

  it("exige un motif, sans coordonnée", async () => {
    await seConnecter(await administrateur());
    for (const vide of [undefined, null, "", "   ", "\u200B\u200B\u200B"]) {
      await expect(retablirContact({ contact: EMAIL, motif: vide })).resolves.toEqual(
        refus(CHAMP_OBLIGATOIRE, "motif"),
      );
    }
    for (const [cible, bavard] of [
      [EMAIL, "Demande de abonne@example.test"],
      [EMAIL, "Demande de abonne (at) example.test"],
      [EMAIL, "Appel du 07 00 00 00 99"],
      [EMAIL, "Appel du ０７００００００９９"],
      [EMAIL, "Voir wa.me/2250700000099"],
      [NUMERO, "Appel du 00-00-00-41"],
      [NUMERO, "Appel du 0700, puis 000041"],
    ]) {
      await expect(retablirContact({ contact: cible, motif: bavard })).resolves.toEqual(
        refus(MOTIF_AVEC_COORDONNEES, "motif"),
      );
    }
    await expect(
      retablirContact({ contact: EMAIL, motif: "a".repeat(301) }),
    ).resolves.toMatchObject({ ok: false });
    expect((await desabonnes()).size).toBe(2);
    expect(await db.journalAudit.count()).toBe(0);
  });

  it("se refuse à un habilité, à un MEMBRE et sans session", async () => {
    for (const acteur of [await habilite(), await sansCommission()]) {
      await seConnecter(acteur);
      await expect(retablirContact({ contact: EMAIL, motif })).resolves.toEqual(
        refus(DROITS_INSUFFISANTS),
      );
    }
    seDeconnecter();
    await expect(retablirContact({ contact: EMAIL, motif })).resolves.toEqual(
      refus("Accès refusé."),
    );
    expect((await desabonnes()).size).toBe(2);
    expect(await db.journalAudit.count()).toBe(0);
  });
});
