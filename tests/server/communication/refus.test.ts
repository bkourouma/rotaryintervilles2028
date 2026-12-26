// Du clic de désabonnement à l'envoi suivant : aucun message d'information ne revient sur un
// contact qui l'a refusé, par aucune cible, aucun canal, ni par une ligne déjà figée.
import { club, dossier, participant } from "../helpers/base";
import {
  administrateur,
  compte,
  habilite,
  membre,
  seConnecter,
  viderCommunication,
} from "./helpers";

import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { creerInscriptionClub } from "@/server/actions/club";
import { creerDossier } from "@/server/actions/inscription";
import { apercuAudience } from "@/server/communication/actions/audiences";
import { creerCampagne } from "@/server/communication/actions/campagnes";
import { seDesabonner } from "@/server/communication/actions/desabonnement";
import {
  desabonnerContact,
  retablirContact,
} from "@/server/communication/actions/desinscriptions";
import {
  envoyerEssaiCampagne,
  lancerCampagne,
  produireLienWhatsApp,
  reprendreEchecsCampagne,
} from "@/server/communication/actions/envois";
import { reinitialiserDebitEssais } from "@/server/communication/campagnes/essai";
import { executerFile } from "@/server/communication/campagnes/lancement";
import { MESSAGES_CAMPAGNE } from "@/server/communication/campagnes/messages";
import { lienDesabonnement } from "@/server/communication/desabonnement";
import { reinitialiserDebitDesabonnement } from "@/server/communication/desabonnement/debit";
import { definirWhatsApp } from "@/server/communication/whatsapp";
import { definirMailer, mailerConsole, type Courriel } from "@/server/courriels";
import { db } from "@/server/db";
import { reinitialiserDebit } from "@/server/debit";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const N = "+2250700000051";
const AUTRE_N = "+2250700000052";
const A = "personne-a@example.test";
const B = "personne-b@example.test";

const envoyer = vi.fn<(c: Courriel) => Promise<void>>();
const envoyerModele = vi.fn<(m: { destinataire: string }) => Promise<{ identifiant: string }>>();

beforeEach(async () => {
  await viderCommunication();
  reinitialiserDebit();
  reinitialiserDebitDesabonnement();
  reinitialiserDebitEssais();
  vi.stubEnv("APP_URL", "https://site.example.test");
  vi.stubEnv("DESABONNEMENT_SECRET", randomBytes(32).toString("hex"));
  envoyer.mockReset().mockResolvedValue(undefined);
  envoyerModele.mockReset().mockImplementation(async () => ({
    identifiant: `wamid.${randomBytes(8).toString("hex")}`,
  }));
  definirMailer({ envoyer });
  definirWhatsApp({ envoyerModele });
});
afterEach(() => {
  vi.unstubAllEnvs();
  definirMailer(mailerConsole);
  definirWhatsApp(undefined);
});

interface Personne {
  email: string;
  telephone: string;
  accordInformation?: boolean;
}

/** Inscription par le formulaire ; le participant, sans accord, a d'autres contacts. */
async function inscrire(payeur: Personne, surcharges: Record<string, unknown> = {}) {
  const resultat = await creerDossier(
    dossier({
      payeur: { ...dossier().payeur, accordInformation: true, ...payeur },
      ...surcharges,
    }),
  );
  if (!resultat.ok) throw new Error(JSON.stringify(resultat.erreurs));
  envoyer.mockClear();
  return resultat.reference;
}

const LIEN = { canal: "WHATSAPP", modeWhatsApp: "LIEN" };
const API = {
  canal: "WHATSAPP",
  modeWhatsApp: "API",
  modeleMetaNom: "modele_fictif",
  modeleMetaLangue: "fr",
};
const EMAIL = { canal: "EMAIL", objet: "Objet fictif" };
const INSCRITS = { type: "INSCRITS" };

async function creer(surcharges: Record<string, unknown>): Promise<string> {
  const creee = await creerCampagne({
    nom: "Campagne fictive",
    categorie: "INFORMATION",
    corps: "Bonjour. {{lienDesabonnement}}",
    cible: INSCRITS,
    ...surcharges,
  });
  if (!creee.ok) throw new Error(JSON.stringify(creee.erreurs));
  return creee.id;
}

const lignesDe = (campagneId: string) =>
  db.destinataireCampagne.findMany({ where: { campagneId }, orderBy: { cle: "asc" } });

async function lancer(surcharges: Record<string, unknown>) {
  const id = await creer(surcharges);
  return { id, resultat: await lancerCampagne({ campagneId: id }) };
}

/** Lance une campagne par lien et rend le jeton du message destiné à `numero`. */
async function jetonRecuPar(numero: string, surcharges: Record<string, unknown> = {}) {
  const { id } = await lancer({ ...LIEN, ...surcharges });
  const ligne = (await lignesDe(id)).find((l) => l.cle === numero)!;
  const produit = await produireLienWhatsApp(ligne.id);
  if (!produit.ok) throw new Error(JSON.stringify(produit.erreurs));
  const texte = new URL(produit.lien).searchParams.get("text")!;
  return decodeURIComponent(/jeton=([^\s&]+)/.exec(texte)![1]);
}

/** Personne n'est joignable : le lancement est refusé, rien n'est créé ni envoyé. */
async function verifierPersonne(surcharges: Record<string, unknown>) {
  const { id, resultat } = await lancer(surcharges);
  expect(JSON.stringify(resultat)).toContain("Aucun destinataire");
  expect(await lignesDe(id)).toEqual([]);
  expect(envoyer).not.toHaveBeenCalled();
  expect(envoyerModele).not.toHaveBeenCalled();
}

describe("désabonnement reçu par WhatsApp", () => {
  beforeEach(async () => seConnecter(await administrateur()));

  it("suit le numéro dans une cible qui ne contient que son autre fiche", async () => {
    await inscrire({ email: A, telephone: N });
    await inscrire(
      { email: B, telephone: N },
      { participants: [participant({ formule: "SIMPLE", telephone: "0700000099" })] },
    );
    await seDesabonner(await jetonRecuPar(N));
    const autre = { type: "INSCRITS", formules: ["SIMPLE"], destinataires: "PAYEURS" };
    for (const canal of [LIEN, API, EMAIL]) {
      await verifierPersonne({ ...canal, cible: autre });
      await verifierPersonne({ ...canal, cible: INSCRITS });
    }
  });

  it("suit le numéro dans une campagne aux clubs, puis au comité", async () => {
    await inscrire({ email: A, telephone: N });
    const contact = { ...club().contact, email: B, telephone: N, accordInformation: true };
    await expect(creerInscriptionClub(club({ contact }))).resolves.toMatchObject({ ok: true });
    // L'accord du club ci-dessus précède le clic.
    await seDesabonner(await jetonRecuPar(N));
    envoyer.mockClear();
    for (const canal of [LIEN, API, EMAIL]) {
      await verifierPersonne({ ...canal, cible: { type: "CLUBS" } });
    }

    const { id: compteId } = await membre("transport");
    await db.profilComite.create({ data: { compteId, telephone: N, whatsapp: AUTRE_N } });
    const cible = { type: "COMITE", selection: "COMMISSION", commission: "transport" };
    for (const canal of [LIEN, API, EMAIL]) await verifierPersonne({ ...canal, cible });
  });

  it("résiste à une réinscription au même numéro et à une autre adresse, sans accord", async () => {
    await inscrire({ email: A, telephone: N });
    await seDesabonner(await jetonRecuPar(N));
    await inscrire({ email: B, telephone: N, accordInformation: false });
    // Un accord enregistré sans passer par le formulaire ne lève rien non plus.
    await db.dossierInscription.updateMany({ data: { accordInformation: true } });
    for (const canal of [LIEN, API, EMAIL]) await verifierPersonne(canal);
  });

  const motif = "Demande de la personne";
  const bilan = async (canal: object, surcharges: object = {}) => {
    const apercu = await apercuAudience({
      ...(canal === EMAIL ? { canal: "EMAIL" } : { canal: "WHATSAPP" }),
      categorie: "INFORMATION",
      cible: INSCRITS,
      ...surcharges,
    });
    if (!apercu.ok) throw new Error(JSON.stringify(apercu.erreurs));
    const { DESABONNE, SANS_ACCORD } = apercu.ecartesParMotif;
    return { joints: apercu.nombreDestinataires, DESABONNE, SANS_ACCORD };
  };

  it("résiste à une réinscription avec accord ; seul un administrateur rouvre", async () => {
    await inscrire({ email: A, telephone: N });
    await seDesabonner(await jetonRecuPar(N));
    // Payeur et participant ne font qu'une fiche, puis deux fiches au contact partagé.
    const elle = { nom: "Essai", prenoms: "Aya", email: A, telephone: N, accordInformation: true };
    await inscrire(elle, { participants: [participant(elle)] });
    for (const canal of [LIEN, API, EMAIL]) {
      await verifierPersonne(canal);
      // Écartés : le participant sans accord du premier dossier, et les deux fiches de A.
      expect(await bilan(canal)).toEqual({ joints: 0, DESABONNE: 2, SANS_ACCORD: 1 });
    }
    await inscrire(
      { email: A, telephone: N },
      { participants: [participant({ email: B, telephone: N, accordInformation: true })] },
    );
    for (const canal of [LIEN, API, EMAIL]) {
      await verifierPersonne(canal);
      expect(await bilan(canal)).toEqual({ joints: 0, DESABONNE: 4, SANS_ACCORD: 1 });
    }

    // Le numéro seul : les fiches qui portent encore l'adresse désabonnée restent écartées.
    await expect(retablirContact({ contact: N, motif })).resolves.toEqual({ ok: true });
    await lancer(EMAIL);
    expect(envoyer.mock.calls.map(([c]) => c.a)).toEqual([B]);
    await expect(retablirContact({ contact: A, motif })).resolves.toEqual({ ok: true });
    envoyer.mockClear();
    await lancer(EMAIL);
    expect(envoyer.mock.calls.map(([c]) => c.a).sort()).toEqual([A, B]);
  });

  it("résiste à l'accord coché par un payeur pour un participant désabonné", async () => {
    await expect(desabonnerContact({ contact: A })).resolves.toEqual({ ok: true });
    await expect(desabonnerContact({ contact: N })).resolves.toEqual({ ok: true });
    const payeur = { email: B, telephone: AUTRE_N };
    await inscrire(payeur, {
      participants: [participant({ email: A, telephone: N, accordInformation: true })],
    });
    for (const canal of [LIEN, API, EMAIL]) {
      const { id, resultat } = await lancer(canal);
      expect(resultat).toMatchObject({ ok: true, destinataires: 1, ecartes: 1 });
      expect(await lignesDe(id)).toContainEqual(
        expect.objectContaining({ email: A, telephone: N, motifEcart: "DESABONNE" }),
      );
      expect(await bilan(canal)).toEqual({ joints: 1, DESABONNE: 1, SANS_ACCORD: 0 });
    }
    expect(envoyer.mock.calls.map(([c]) => c.a)).toEqual([B]);
    expect(envoyerModele.mock.calls.map(([m]) => m.destinataire)).toEqual([AUTRE_N]);
  });

  it("l'aperçu dit « désabonné » pour un club et un membre du comité", async () => {
    const contact = { ...club().contact, email: B, telephone: N, accordInformation: true };
    await expect(creerInscriptionClub(club({ contact }))).resolves.toMatchObject({ ok: true });
    const { id: compteId } = await membre("transport");
    await db.profilComite.create({ data: { compteId, telephone: N } });
    await desabonnerContact({ contact: N });
    const comite = { type: "COMITE", selection: "COMMISSION", commission: "transport" };
    for (const cible of [{ type: "CLUBS" }, comite]) {
      for (const canal of [LIEN, EMAIL]) {
        expect(await bilan(canal, { cible })).toEqual({ joints: 0, DESABONNE: 1, SANS_ACCORD: 0 });
      }
    }
  });

  it("les messages pratiques partent toujours", async () => {
    await inscrire({ email: A, telephone: N });
    await seDesabonner(await jetonRecuPar(N));
    const pratique = {
      categorie: "PRATIQUE",
      corps: "Bonjour.",
      cible: { type: "INSCRITS", destinataires: "PAYEURS" },
    };
    const { id } = await lancer({ ...LIEN, ...pratique });
    const [ligne] = await lignesDe(id);
    await expect(produireLienWhatsApp(ligne.id)).resolves.toMatchObject({ ok: true });
    await lancer({ ...API, ...pratique });
    expect(envoyerModele).toHaveBeenCalledOnce();
    await lancer({ ...EMAIL, ...pratique });
    expect(envoyer.mock.calls.map(([c]) => c.a)).toEqual([A]);
  });

  it("un membre du comité a son lien ; il désabonne aussi son adresse", async () => {
    const { id: compteId, email } = await membre("transport");
    await db.profilComite.create({ data: { compteId, whatsapp: N } });
    const cible = { type: "COMITE", selection: "COMMISSION", commission: "transport" };
    await seDesabonner(await jetonRecuPar(N, { cible }));
    const contacts = await db.contactCommunication.findMany({
      where: { desabonneLe: { not: null } },
    });
    expect(contacts.map((c) => c.email ?? c.telephone).sort()).toEqual([N, email]);
    for (const canal of [LIEN, EMAIL]) await verifierPersonne({ ...canal, cible });
  });

  it("une fiche sans adresse utilisable a un lien pour son seul numéro", async () => {
    await inscrire({ email: A, telephone: N });
    await db.dossierInscription.updateMany({ data: { payeurEmail: "" } });
    await seDesabonner(await jetonRecuPar(N));
    expect(
      await db.contactCommunication.findMany({ select: { email: true, telephone: true } }),
    ).toEqual([{ email: null, telephone: N }]);
    await verifierPersonne(LIEN);
  });
});

describe("lignes figées avant le désabonnement", () => {
  beforeEach(async () => {
    await seConnecter(await administrateur());
    await inscrire({ email: A, telephone: N });
  });
  const ECARTEE = { statut: "ECARTE", motifEcart: "DESABONNE" };

  /** Désabonne le numéro SEUL : la ligne, elle, porte aussi l'adresse. */
  const desabonnerNumero = async () =>
    seDesabonner(
      new URL(
        await lienDesabonnement("WHATSAPP", { email: null, telephone: N }),
      ).searchParams.get("jeton"),
    );

  it("WhatsApp par lien : plus de lien", async () => {
    const { id } = await lancer(LIEN);
    const [ligne] = (await lignesDe(id)).filter((l) => l.statut === "A_ENVOYER");
    await desabonnerNumero();
    const refus = await produireLienWhatsApp(ligne.id);
    expect(refus.ok).toBe(false);
    expect(JSON.stringify(refus)).not.toMatch(/0700000051|personne-a/);
    expect((await lignesDe(id)).find((l) => l.id === ligne.id)).toMatchObject(ECARTEE);
  });

  it.each([
    ["API", API, envoyerModele],
    ["e-mail", EMAIL, envoyer],
  ] as const)("file, %s : une reprise d'échec n'envoie rien", async (_cas, canal, transport) => {
    transport.mockRejectedValueOnce(
      Object.assign(new Error("refus fictif"), { responseCode: 550 }),
    );
    const { id } = await lancer(canal);
    expect(transport).toHaveBeenCalledOnce();
    await reprendreEchecsCampagne({ campagneId: id, inclureIssuesInconnues: true });
    await desabonnerNumero();
    await expect(executerFile()).resolves.toMatchObject({ ecartes: 1, envoyes: 0 });
    expect(transport).toHaveBeenCalledOnce();
    expect((await lignesDe(id)).find((l) => l.motifEcart === "DESABONNE")).toMatchObject(ECARTEE);
  });

  it("comité : sa préférence de courriel et ses autres contacts sont relus", async () => {
    const membres = [await membre("transport"), await membre("transport")];
    const cible = { type: "COMITE", selection: "COMMISSION", commission: "transport" };
    vi.stubEnv("COMMUNICATION_TAILLE_LOT", "1");
    envoyer.mockRejectedValueOnce(Object.assign(new Error("plus tard"), { responseCode: 451 }));
    const { id } = await lancer({ ...EMAIL, cible });
    await db.destinataireCampagne.updateMany({ data: { prochaineTentativeLe: null } });
    vi.stubEnv("COMMUNICATION_TAILLE_LOT", "20");

    await db.compteComite.update({
      where: { id: membres[0].id },
      data: { rappelsCourriel: false },
    });
    await db.profilComite.create({ data: { compteId: membres[1].id, whatsapp: N } });
    await desabonnerNumero();
    await expect(executerFile()).resolves.toMatchObject({ ecartes: 2, envoyes: 0 });
    expect(await lignesDe(id)).toMatchObject([ECARTEE, ECARTEE]);
    expect(envoyer).toHaveBeenCalledOnce();
  });
});

describe("compte du comité désactivé après le lancement", () => {
  const COMMISSION = { type: "COMITE", selection: "COMMISSION", commission: "transport" };
  const ECARTEE = { statut: "ECARTE", motifEcart: "COMPTE_DESACTIVE" };
  const desactiver = (id: string) =>
    db.compteComite.update({ where: { id }, data: { actif: false } });
  const CATEGORIES = [
    { categorie: "PRATIQUE", corps: "Bonjour {{prenom}}." },
    { categorie: "INFORMATION" },
  ];
  let parti: string;
  let reste: string;

  beforeEach(async () => {
    [parti, reste] = [(await membre("transport")).id, (await membre("transport")).id];
    await db.profilComite.createMany({
      data: [
        { compteId: parti, whatsapp: N },
        { compteId: reste, whatsapp: AUTRE_N },
      ],
    });
    await seConnecter(await administrateur());
  });

  it.each(
    CATEGORIES.flatMap((message) => [
      { cas: `${message.categorie}, e-mail`, canal: EMAIL, message, transport: envoyer },
      { cas: `${message.categorie}, API`, canal: API, message, transport: envoyerModele },
    ]),
  )("file, $cas : rien ne part pour lui seul", async ({ canal, message, transport }) => {
    transport.mockRejectedValue(Object.assign(new Error("fictif"), { responseCode: 550 }));
    const { id } = await lancer({ ...canal, ...message, cible: COMMISSION });
    expect(transport).toHaveBeenCalledTimes(2);
    await reprendreEchecsCampagne({ campagneId: id, inclureIssuesInconnues: true });
    await desactiver(parti);
    transport.mockReset().mockResolvedValue({ identifiant: "wamid.fictif" } as never);
    await expect(executerFile()).resolves.toMatchObject({ ecartes: 1, envoyes: 1 });
    expect(transport).toHaveBeenCalledOnce();
    const lignes = await lignesDe(id);
    expect(lignes.find((l) => l.source === `compte:${parti}`)).toMatchObject(ECARTEE);
    expect(lignes.find((l) => l.source === `compte:${reste}`)).toMatchObject({ statut: "ENVOYE" });
  });

  it.each(CATEGORIES)("WhatsApp par lien, $categorie : plus de lien", async (categorie) => {
    const { id } = await lancer({ ...LIEN, ...categorie, cible: COMMISSION });
    await desactiver(parti);
    const de = async (compteId: string) =>
      (await lignesDe(id)).find((l) => l.source === `compte:${compteId}`)!;
    await expect(produireLienWhatsApp((await de(parti)).id)).resolves.toEqual({
      ok: false,
      erreurs: { _global: [MESSAGES_CAMPAGNE.COMPTE_DESACTIVE] },
    });
    expect(await de(parti)).toMatchObject(ECARTEE);
    await expect(produireLienWhatsApp((await de(reste)).id)).resolves.toMatchObject({ ok: true });
  });
});

describe("campagne planifiée : tout est relu à l'échéance", () => {
  it.each([
    ["e-mail", EMAIL],
    ["API", API],
  ])("%s : désabonnement, accord et préférence", async (_cas, canal) => {
    await seConnecter(await habilite());
    const PAYEURS = { type: "INSCRITS", destinataires: "PAYEURS" };
    await inscrire({ email: A, telephone: N });
    const referenceSansAccord = await inscrire({ email: B, telephone: AUTRE_N });
    const reste = { email: "reste@example.test", telephone: "+2250700000053" };
    await inscrire(reste);
    const tardif = { email: "tardif@example.test", telephone: "+2250700000054" };
    const referenceTardive = await inscrire({ ...tardif, accordInformation: false });

    const id = await creer({ ...canal, cible: PAYEURS });
    await expect(
      lancerCampagne({ campagneId: id, planifieeLe: "2099-01-01T00:00:00Z" }),
    ).resolves.toMatchObject({ ok: true, statut: "PLANIFIEE", destinataires: 3, ecartes: 1 });

    const jeton = new URL(
      await lienDesabonnement("EMAIL", { email: A, telephone: N }),
    ).searchParams.get("jeton");
    await seDesabonner(jeton);
    const accorder = (reference: string, accordInformation: boolean) =>
      db.dossierInscription.update({ where: { reference }, data: { accordInformation } });
    await accorder(referenceSansAccord, false);
    await accorder(referenceTardive, true);

    await db.campagne.update({ where: { id }, data: { planifieeLe: new Date(0) } });
    await expect(executerFile()).resolves.toMatchObject({ lancees: 1, envoyes: 2 });
    const joints =
      canal === EMAIL
        ? envoyer.mock.calls.map(([c]) => c.a)
        : envoyerModele.mock.calls.map(([m]) => m.destinataire);
    const champ = canal === EMAIL ? "email" : "telephone";
    expect(joints.sort()).toEqual([reste[champ], tardif[champ]].sort());
    const motifs = (await lignesDe(id)).flatMap((l) => l.motifEcart ?? []);
    expect(motifs.sort()).toEqual(["DESABONNE", "SANS_ACCORD"]);
  });
});

describe("essai à soi-même", () => {
  const COMITE = { type: "COMITE", selection: "TOUS" };

  it.each([
    ["e-mail", EMAIL],
    ["API", API],
    ["par lien", LIEN],
  ])("%s : ne change aucune ligne, ni aucun contact", async (_cas, canal) => {
    const admin = await administrateur();
    const autre = await compte();
    for (const [i, { id }] of [admin, autre].entries()) {
      await db.profilComite.create({ data: { compteId: id, whatsapp: `+225070000006${i}` } });
    }
    await seConnecter(admin);
    vi.stubEnv("COMMUNICATION_TAILLE_LOT", "1");
    const { id } = await lancer({ ...canal, cible: COMITE });
    const photo = async () => ({
      lignes: await lignesDe(id),
      campagne: await db.campagne.findUnique({ where: { id } }),
      contacts: await db.contactCommunication.findMany(),
    });
    const avant = await photo();
    expect(avant.lignes).toHaveLength(2);
    envoyer.mockClear();
    envoyerModele.mockClear();

    await expect(envoyerEssaiCampagne(id)).resolves.toMatchObject({ ok: true });
    expect(await photo()).toEqual(avant);
    expect(envoyer.mock.calls.map(([c]) => c.a)).toEqual(canal === EMAIL ? [admin.email] : []);
    expect(envoyerModele.mock.calls.map(([m]) => m.destinataire)).toEqual(
      canal === API ? ["+2250700000060"] : [],
    );
  });

  it("exige le droit d'écrire à la cible, et une campagne visible", async () => {
    await seConnecter(await administrateur());
    const auComite = await creer({ ...EMAIL, cible: COMITE });
    const auxInscrits = await creer(EMAIL);
    await seConnecter(await habilite());
    await expect(envoyerEssaiCampagne(auComite)).resolves.toMatchObject({ ok: false });
    await expect(envoyerEssaiCampagne(auxInscrits)).resolves.toMatchObject({ ok: true });
    envoyer.mockClear();
    await seConnecter(await membre("transport"));
    for (const id of [auComite, auxInscrits]) {
      await expect(envoyerEssaiCampagne(id)).resolves.toMatchObject({ ok: false });
    }
    expect(envoyer).not.toHaveBeenCalled();
  });
});
