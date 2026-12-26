import {
  administrateur,
  compte,
  habilite,
  membre,
  responsable,
  sansCommission,
  seConnecter,
  seDeconnecter,
  viderCommunication,
} from "./helpers";
import { dossier, participant } from "../helpers/base";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { creerDossier } from "@/server/actions/inscription";
import { apercuAudience } from "@/server/communication/actions/audiences";
import * as envois from "@/server/communication/actions/envois";
import * as campagnes from "@/server/communication/actions/campagnes";
import { reinitialiserDebitEssais } from "@/server/communication/campagnes/essai";
import { empreinteEnvoi } from "@/server/communication/campagnes/empreinte";
import { MESSAGES_CAMPAGNE } from "@/server/communication/campagnes/messages";
import { NUMERO_INJOIGNABLE } from "@/server/communication/constantes";
import { definirWhatsApp } from "@/server/communication/whatsapp";
import { definirMailer, mailerConsole, type Courriel } from "@/server/courriels";
import { db } from "@/server/db";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const envoyes: Courriel[] = [];
const REFUS = { ok: false, erreurs: { _global: ["Accès refusé."] } };
const COMITE = { type: "COMITE", selection: "TOUS" } as const;
const INSCRITS = { type: "INSCRITS" } as const;

beforeEach(async () => {
  await viderCommunication();
  envoyes.length = 0;
  reinitialiserDebitEssais();
  vi.stubEnv("APP_URL", "https://site.example.test");
  definirMailer({ envoyer: async (c) => void envoyes.push(c) });
  definirWhatsApp(null);
});
afterEach(() => {
  vi.unstubAllEnvs();
  definirWhatsApp(undefined);
});

const brouillon = (surcharges: Record<string, unknown> = {}) => ({
  nom: "Campagne fictive",
  canal: "EMAIL",
  categorie: "PRATIQUE",
  objet: "Objet fictif",
  corps: "Bonjour {{prenom}}.",
  cible: COMITE,
  ...surcharges,
});

async function creer(surcharges: Record<string, unknown> = {}): Promise<string> {
  const resultat = await campagnes.creerCampagne(brouillon(surcharges));
  if (!resultat.ok) throw new Error(JSON.stringify(resultat.erreurs));
  return resultat.id;
}

async function connecterAdmin() {
  const admin = await administrateur();
  await seConnecter(admin);
  return admin;
}

const lignesDe = (campagneId: string) =>
  db.destinataireCampagne.findMany({ where: { campagneId }, orderBy: { cle: "asc" } });
const statutDe = async (id: string) =>
  (await db.campagne.findUniqueOrThrow({ where: { id } })).statut;

async function inscrire(surcharges: Record<string, unknown> = {}) {
  const resultat = await creerDossier(dossier(surcharges));
  expect(resultat).toMatchObject({ ok: true });
  envoyes.length = 0;
}

const avecAccord = () =>
  inscrire({ participants: [participant({ accordInformation: true })] });

describe("brouillons et lancement", () => {
  it("copie le contenu d'un modèle et ne le suit plus", async () => {
    await connecterAdmin();
    const modele = await db.modeleMessage.create({
      data: {
        nom: "Modèle fictif",
        canal: "EMAIL",
        categorie: "PRATIQUE",
        objet: "Objet du modèle",
        corps: "Corps du modèle.",
      },
    });
    const resultat = await campagnes.creerCampagne({
      nom: "Depuis un modèle",
      modeleId: modele.id,
      cible: COMITE,
    });
    expect(resultat).toMatchObject({ ok: true });
    await db.modeleMessage.delete({ where: { id: modele.id } });
    const [campagne] = await db.campagne.findMany();
    expect(campagne).toMatchObject({
      objet: "Objet du modèle",
      corps: "Corps du modèle.",
      typeCible: "COMITE",
      commission: null,
    });
  });

  it("fige l'audience, envoie, termine et refuse un second lancement", async () => {
    await connecterAdmin();
    await compte();
    const id = await creer();
    const resultat = await envois.lancerCampagne({ campagneId: id });
    expect(resultat).toMatchObject({ ok: true, statut: "TERMINEE", destinataires: 2 });
    expect(envoyes).toHaveLength(2);
    expect(envoyes[0]).toMatchObject({ type: "campagne", sujet: "Objet fictif" });
    await expect(envois.lancerCampagne({ campagneId: id })).resolves.toMatchObject({ ok: false });
    expect(envoyes).toHaveLength(2);
    expect(await lignesDe(id)).toHaveLength(2);
    await expect(
      campagnes.modifierCampagne({ campagneId: id, ...brouillon() }),
    ).resolves.toMatchObject({ ok: false });
  });

  it("n'envoie qu'une fois quand deux lancements sont simultanés", async () => {
    await connecterAdmin();
    const id = await creer();
    const resultats = await Promise.all([
      envois.lancerCampagne({ campagneId: id }),
      envois.lancerCampagne({ campagneId: id }),
    ]);
    expect(resultats.filter((r) => r.ok)).toHaveLength(1);
    expect(envoyes).toHaveLength(1);
  });

  it("écarte et compte ceux à qui une donnée du message manque", async () => {
    await connecterAdmin();
    await avecAccord();
    const id = await creer({ cible: INSCRITS, corps: "Club {{club}}." });
    await expect(envois.lancerCampagne({ campagneId: id })).resolves.toMatchObject({ ok: true });
    const ecartees = (await lignesDe(id)).filter((l) => l.motifEcart === "DONNEE_MANQUANTE");
    expect(ecartees.every((l) => l.statut === "ECARTE")).toBe(true);
    const detail = await campagnes.lireCampagne(id);
    expect(detail).toMatchObject({ ok: true });
  });

  it.each([
    ["un passage à compléter", { corps: "Lieu : [à compléter : lieu]" }, "à compléter"],
    ["une variable inconnue", { corps: "{{inconnue}}" }, "Variables inconnues"],
    [
      "aucun destinataire",
      { cible: { type: "COMITE", selection: "RESPONSABLES" } },
      "Aucun destinataire",
    ],
    ["WhatsApp API sans prestataire", { canal: "WHATSAPP", modeWhatsApp: "API" }, "configuré"],
  ])("refuse de lancer avec %s", async (_cas, surcharges, message) => {
    await connecterAdmin();
    const id = await creer(surcharges);
    const resultat = await envois.lancerCampagne({ campagneId: id });
    expect(resultat.ok).toBe(false);
    expect(JSON.stringify(resultat)).toContain(message);
    expect(await statutDe(id)).toBe("BROUILLON");
    expect(await db.destinataireCampagne.count()).toBe(0);
  });

  it("refuse l'envoi automatique sans modèle Meta", async () => {
    await connecterAdmin();
    definirWhatsApp({ envoyerModele: async () => ({ identifiant: "x" }) });
    const id = await creer({ canal: "WHATSAPP", modeWhatsApp: "API" });
    const resultat = await envois.lancerCampagne({ campagneId: id });
    expect(resultat).toMatchObject({ ok: false, erreurs: { modeleMetaNom: expect.any(Array) } });
  });

  it("exige {{lienDesabonnement}} d'une information envoyée par l'API WhatsApp", async () => {
    const admin = await connecterAdmin();
    await db.profilComite.create({
      data: { compteId: admin.id, whatsapp: "+2250700000021" },
    });
    const envoyerModele = vi.fn(async () => ({ identifiant: "wamid.fictif" }));
    definirWhatsApp({ envoyerModele });
    const api = {
      canal: "WHATSAPP",
      modeWhatsApp: "API",
      categorie: "INFORMATION",
      modeleMetaNom: "modele_fictif",
      modeleMetaLangue: "fr",
    };
    const sans = await creer(api);
    for (const planifieeLe of [undefined, "2099-01-01T00:00:00Z"]) {
      const resultat = await envois.lancerCampagne({ campagneId: sans, planifieeLe });
      expect(resultat).toMatchObject({
        ok: false,
        erreurs: { corps: [expect.stringContaining("{{lienDesabonnement}}")] },
      });
    }
    expect(await statutDe(sans)).toBe("BROUILLON");
    expect(await db.destinataireCampagne.count()).toBe(0);
    expect(envoyerModele).not.toHaveBeenCalled();

    const permis = [
      { ...api, corps: "Bonjour {{prenom}}. Arrêt : {{ lienDesabonnement }}" },
      { ...api, categorie: "PRATIQUE" },
      { ...api, modeWhatsApp: "LIEN" },
    ];
    for (const surcharges of permis) {
      const id = await creer(surcharges);
      await expect(envois.lancerCampagne({ campagneId: id })).resolves.toMatchObject({
        ok: true,
      });
    }
  });

  it("refuse l'e-mail en production sans SMTP, mais l'admet ailleurs", async () => {
    const admin = await connecterAdmin();
    const id = await creer();
    definirMailer(mailerConsole);
    // Le nom du cookie de session dépend de NODE_ENV : on se reconnecte.
    vi.stubEnv("NODE_ENV", "production");
    await seConnecter(admin);
    const refus = await envois.lancerCampagne({ campagneId: id });
    expect(JSON.stringify(refus)).toContain("compte d’envoi non configuré");
    expect(await statutDe(id)).toBe("BROUILLON");

    vi.stubEnv("NODE_ENV", "test");
    await seConnecter(admin);
    const console_ = vi.spyOn(console, "info").mockImplementation(() => {});
    await expect(envois.lancerCampagne({ campagneId: id })).resolves.toMatchObject({ ok: true });
    expect((await lignesDe(id)).map((l) => l.statut)).toEqual(["ENVOYE"]);
    console_.mockRestore();
  });

  it("journalise sans adresse", async () => {
    await connecterAdmin();
    const id = await creer();
    await envois.lancerCampagne({ campagneId: id });
    const journal = await db.journalAudit.findMany();
    expect(journal.map((j) => j.action)).toContain("CAMPAGNE_LANCEE");
    expect(JSON.stringify(journal)).not.toContain("@");
  });

  describe("empreinte de l'aperçu", () => {
    const apercu = async () => {
      const { canal, categorie, objet, corps, cible } = brouillon();
      const resultat = await apercuAudience({ canal, categorie, objet, corps, cible });
      if (!resultat.ok) throw new Error(JSON.stringify(resultat.erreurs));
      return resultat.empreinte!;
    };
    const PERIME = { ok: false, erreurs: { _global: [MESSAGES_CAMPAGNE.APERCU_PERIME] } };

    it("lance quand rien n'a changé", async () => {
      await connecterAdmin();
      const id = await creer();
      const empreinte = await apercu();
      await expect(envois.lancerCampagne({ campagneId: id, empreinte })).resolves.toMatchObject({
        ok: true,
        destinataires: 1,
      });
    });

    it.each([undefined, "2099-01-01T00:00:00Z"])(
      "refuse sans rien écrire si les destinataires ou le texte ont changé (%s)",
      async (planifieeLe) => {
        await connecterAdmin();
        const id = await creer();
        const empreinte = await apercu();
        await compte();
        await expect(
          envois.lancerCampagne({ campagneId: id, empreinte, planifieeLe }),
        ).resolves.toEqual(PERIME);
        const neuve = await apercu();
        await db.campagne.update({ where: { id }, data: { corps: "Autre texte." } });
        await expect(
          envois.lancerCampagne({ campagneId: id, empreinte: neuve, planifieeLe }),
        ).resolves.toEqual(PERIME);
        expect(await statutDe(id)).toBe("BROUILLON");
        expect(await db.destinataireCampagne.count()).toBe(0);
        expect(envoyes).toHaveLength(0);
      },
    );

    it("tient compte des destinataires au-delà du centième", () => {
      const contenu = { canal: "EMAIL", categorie: "PRATIQUE", objet: "O", corps: "C" } as const;
      const cles = Array.from({ length: 101 }, (_, i) => `d${i}@example.test`);
      expect(empreinteEnvoi(contenu, cles)).not.toBe(empreinteEnvoi(contenu, cles.slice(0, 100)));
      expect(empreinteEnvoi(contenu, cles)).toBe(empreinteEnvoi(contenu, [...cles].reverse()));
    });
  });

  it("refuse de passer une information enregistrée en message pratique", async () => {
    await connecterAdmin();
    const campagneId = await creer({ categorie: "INFORMATION", cible: INSCRITS });
    await expect(
      campagnes.modifierCampagne({ campagneId, ...brouillon({ cible: INSCRITS }) }),
    ).resolves.toEqual({
      ok: false,
      erreurs: { categorie: [MESSAGES_CAMPAGNE.INFORMATION_VERS_PRATIQUE] },
    });
    expect((await db.campagne.findUniqueOrThrow({ where: { id: campagneId } })).categorie).toBe(
      "INFORMATION",
    );
  });

  it("compte la longueur du texte après conversion des retours à la ligne", async () => {
    await connecterAdmin();
    await creer({ corps: "a\r\n".repeat(1999) + "ab" });
    const [{ corps }] = await db.campagne.findMany();
    expect(corps).toHaveLength(4000);
  });

  it("planifie dans le futur seulement, sans figer", async () => {
    await connecterAdmin();
    const id = await creer();
    await expect(
      envois.lancerCampagne({ campagneId: id, planifieeLe: "2020-01-01T00:00:00Z" }),
    ).resolves.toMatchObject({ ok: false, erreurs: { planifieeLe: expect.any(Array) } });
    await expect(
      envois.lancerCampagne({ campagneId: id, planifieeLe: "2099-01-01T00:00:00Z" }),
    ).resolves.toMatchObject({ ok: true, statut: "PLANIFIEE", destinataires: 1 });
    expect(await db.destinataireCampagne.count()).toBe(0);
    expect(envoyes).toHaveLength(0);
  });

  it("annule un brouillon, une planifiée ou une campagne en cours, pas une terminée", async () => {
    await connecterAdmin();
    await creerProfilWhatsApp();
    const enCours = await creer({ canal: "WHATSAPP" });
    await envois.lancerCampagne({ campagneId: enCours });
    const termine = await creer();
    await envois.lancerCampagne({ campagneId: termine });
    const libre = await creer();
    for (const campagneId of [enCours, libre]) {
      await expect(envois.annulerCampagne({ campagneId })).resolves.toEqual({ ok: true });
      expect(await statutDe(campagneId)).toBe("ANNULEE");
    }
    await expect(envois.annulerCampagne({ campagneId: termine })).resolves.toMatchObject({
      ok: false,
    });
    await expect(
      envois.reprendreEchecsCampagne({ campagneId: enCours }),
    ).resolves.toMatchObject({ ok: false });
  });
});

/** Donne un numéro fictif à tous les comptes. */
async function creerProfilWhatsApp() {
  const comptes = await db.compteComite.findMany({ orderBy: { createdAt: "asc" } });
  for (const [i, { id }] of comptes.entries()) {
    await db.profilComite.upsert({
      where: { compteId: id },
      create: { compteId: id, whatsapp: `+22507000000${10 + i}` },
      update: {},
    });
  }
}

describe("WhatsApp par lien", () => {
  async function preparer(surcharges: Record<string, unknown> = {}) {
    const admin = await connecterAdmin();
    await creerProfilWhatsApp();
    const id = await creer({ canal: "WHATSAPP", ...surcharges });
    await expect(envois.lancerCampagne({ campagneId: id })).resolves.toMatchObject({ ok: true });
    const [ligne] = await lignesDe(id);
    return { admin, id, ligne };
  }

  it("prévient le second membre et ne réécrit rien", async () => {
    const admin = await connecterAdmin();
    await avecAccord();
    const id = await creer({ canal: "WHATSAPP", cible: INSCRITS });
    await envois.lancerCampagne({ campagneId: id });
    const [{ id: ligne }] = await lignesDe(id);
    await envois.marquerEnvoye(ligne);
    const premiere = await db.destinataireCampagne.findUniqueOrThrow({ where: { id: ligne } });
    await seConnecter(await habilite());
    const refus = { ok: false, erreurs: { _global: [MESSAGES_CAMPAGNE.DEJA_MARQUE_ENVOYE] } };
    await expect(envois.marquerEnvoye(ligne)).resolves.toEqual(refus);
    await expect(envois.signalerNumeroInjoignable(ligne)).resolves.toEqual(refus);
    expect((await lignesDe(id)).find((l) => l.id === ligne)).toEqual(premiere);
    expect(premiere.marqueParId).toBe(admin.id);
  });

  it("clôt un numéro injoignable, sans reprise possible, et termine la campagne", async () => {
    const { admin, id, ligne } = await preparer();
    await expect(envois.signalerNumeroInjoignable(ligne.id)).resolves.toEqual({ ok: true });
    await expect(envois.signalerNumeroInjoignable(ligne.id)).resolves.toEqual({ ok: true });
    expect((await lignesDe(id))[0]).toMatchObject({
      statut: "ECHEC",
      erreur: NUMERO_INJOIGNABLE,
      marqueParId: admin.id,
      envoyeLe: null,
    });
    expect(await statutDe(id)).toBe("TERMINEE");
    await expect(envois.marquerEnvoye(ligne.id)).resolves.toEqual({
      ok: false,
      erreurs: { _global: [MESSAGES_CAMPAGNE.DEJA_INJOIGNABLE] },
    });
    await expect(envois.reprendreEchecsCampagne({ campagneId: id })).resolves.toEqual({
      ok: true,
      repris: 0,
    });
    expect(await statutDe(id)).toBe("TERMINEE");
  });

  it("réserve le signalement aux administrateurs, habilités et à l'auteur", async () => {
    const { ligne } = await preparer();
    await seConnecter(await sansCommission());
    await expect(envois.signalerNumeroInjoignable(ligne.id)).resolves.toMatchObject({ ok: false });
    expect((await db.destinataireCampagne.findUniqueOrThrow({ where: { id: ligne.id } })).statut)
      .toBe("A_ENVOYER");
  });

  it("écarte avec son motif une ligne dont une variable manque", async () => {
    const { id, ligne } = await preparer();
    await db.destinataireCampagne.update({
      where: { id: ligne.id },
      data: { variables: { ...(ligne.variables as object), prenom: null } },
    });
    await expect(envois.produireLienWhatsApp(ligne.id)).resolves.toMatchObject({ ok: false });
    expect((await lignesDe(id))[0]).toMatchObject({
      statut: "ECARTE",
      motifEcart: "DONNEE_MANQUANTE",
    });
    expect(await statutDe(id)).toBe("TERMINEE");
  });

  it("produit le lien à la demande puis marque une seule fois", async () => {
    const { admin, id, ligne } = await preparer({ corps: "Réunion & été {{prenom}}" });
    expect(ligne.statut).toBe("A_ENVOYER");
    const resultat = await envois.produireLienWhatsApp(ligne.id);
    expect(resultat.ok && resultat.lien).toContain(
      "https://wa.me/2250700000010?text=R%C3%A9union%20%26%20%C3%A9t%C3%A9",
    );
    await expect(envois.marquerEnvoye(ligne.id)).resolves.toEqual({ ok: true });
    const [premiere] = await lignesDe(id);
    await expect(envois.marquerEnvoye(ligne.id)).resolves.toEqual({ ok: true });
    const [seconde] = await lignesDe(id);
    expect(seconde).toMatchObject({ statut: "MARQUE_ENVOYE", marqueParId: admin.id });
    expect(seconde.envoyeLe).toEqual(premiere.envoyeLe);
    expect(await statutDe(id)).toBe("TERMINEE");
    await expect(envois.produireLienWhatsApp(ligne.id)).resolves.toMatchObject({ ok: false });
    const journal = JSON.stringify(await db.journalAudit.findMany());
    expect(journal).not.toContain("wa.me");
    expect(journal).not.toContain("+225");
  });

  it("revérifie le désabonnement avant de produire le lien", async () => {
    const { id, ligne } = await preparer({ categorie: "INFORMATION" });
    await db.contactCommunication.update({
      where: { email: ligne.email! },
      data: { desabonneLe: new Date() },
    });
    await expect(envois.produireLienWhatsApp(ligne.id)).resolves.toMatchObject({ ok: false });
    expect((await lignesDe(id))[0]).toMatchObject({
      statut: "ECARTE",
      motifEcart: "DESABONNE",
    });
    expect(await statutDe(id)).toBe("TERMINEE");
  });

  it("refuse le lien et le marquage à un compte non habilité", async () => {
    const { ligne } = await preparer();
    await seConnecter(await sansCommission());
    await expect(envois.produireLienWhatsApp(ligne.id)).resolves.toMatchObject({ ok: false });
    await expect(envois.marquerEnvoye(ligne.id)).resolves.toMatchObject({ ok: false });
    expect((await db.destinataireCampagne.findUniqueOrThrow({ where: { id: ligne.id } })).statut)
      .toBe("A_ENVOYER");
  });
});

describe("envoi d'essai", () => {
  it("n'écrit qu'à soi-même, sans ligne, et limite la fréquence", async () => {
    const admin = await connecterAdmin();
    await compte();
    const id = await creer({ categorie: "INFORMATION" });
    for (let i = 0; i < 5; i += 1) {
      await expect(envois.envoyerEssaiCampagne(id)).resolves.toEqual({ ok: true, lien: null });
    }
    await expect(envois.envoyerEssaiCampagne(id)).resolves.toMatchObject({ ok: false });
    expect(envoyes).toHaveLength(5);
    expect(new Set(envoyes.map((c) => c.a))).toEqual(new Set([admin.email]));
    expect(envoyes[0].sujet).toBe("[Essai] Objet fictif");
    expect(envoyes[0].texte).not.toContain("jeton=");
    expect(await db.destinataireCampagne.count()).toBe(0);
    expect(await db.contactCommunication.count()).toBe(0);
  });

  it("WhatsApp : lien vers le numéro de son propre profil", async () => {
    await connecterAdmin();
    const id = await creer({ canal: "WHATSAPP" });
    await expect(envois.envoyerEssaiCampagne(id)).resolves.toMatchObject({ ok: false });
    await creerProfilWhatsApp();
    const resultat = await envois.envoyerEssaiCampagne(id);
    expect(resultat.ok && resultat.lien).toMatch(/^https:\/\/wa\.me\/2250700000010\?text=/);
  });
});

describe("droits", () => {
  const actions = [
    () => campagnes.creerCampagne(brouillon()),
    () => campagnes.listerCampagnes({}),
    () => campagnes.lireCampagne("x"),
    () => campagnes.listerDestinatairesCampagne({ campagneId: "x" }),
    () => campagnes.modifierCampagne({ campagneId: "x", ...brouillon() }),
    () => envois.lancerCampagne({ campagneId: "x" }),
    () => envois.annulerCampagne({ campagneId: "x" }),
    () => envois.reprendreEchecsCampagne({ campagneId: "x" }),
    () => envois.envoyerEssaiCampagne("x"),
    () => envois.produireLienWhatsApp("x"),
    () => envois.marquerEnvoye("x"),
  ];

  it("refuse toute action sans session ou avec un compte désactivé", async () => {
    for (const action of actions) await expect(action()).resolves.toEqual(REFUS);
    const admin = await connecterAdmin();
    await db.compteComite.update({ where: { id: admin.id }, data: { actif: false } });
    for (const action of actions) await expect(action()).resolves.toEqual(REFUS);
    seDeconnecter();
    expect(await db.campagne.count()).toBe(0);
  });

  it("l'habilité écrit aux inscrits, pas au comité", async () => {
    await seConnecter(await habilite());
    await expect(
      campagnes.creerCampagne(brouillon({ cible: INSCRITS })),
    ).resolves.toMatchObject({ ok: true });
    await expect(campagnes.creerCampagne(brouillon())).resolves.toMatchObject({ ok: false });
  });

  it("le responsable n'écrit qu'à sa commission", async () => {
    await membre("transport");
    await seConnecter(await responsable("transport"));
    const sienne = { type: "COMITE", selection: "COMMISSION", commission: "transport" };
    const autre = { ...sienne, commission: "finances" };
    const id = await creer({ cible: sienne });
    await expect(campagnes.creerCampagne(brouillon({ cible: autre }))).resolves.toMatchObject({
      ok: false,
    });
    await expect(campagnes.creerCampagne(brouillon({ cible: INSCRITS }))).resolves.toMatchObject({
      ok: false,
    });
    await expect(
      campagnes.modifierCampagne({ campagneId: id, ...brouillon({ cible: COMITE }) }),
    ).resolves.toMatchObject({ ok: false });
    await expect(envois.lancerCampagne({ campagneId: id })).resolves.toMatchObject({ ok: true });
  });

  it("un membre ne voit que l'historique du comité, sans les destinataires", async () => {
    await connecterAdmin();
    await avecAccord();
    const comite = await creer();
    await envois.lancerCampagne({ campagneId: comite });
    const inscrits = await creer({ cible: INSCRITS });
    const brouillonComite = await creer();

    await seConnecter(await membre("transport"));
    const liste = await campagnes.listerCampagnes({});
    expect(liste.ok && liste.elements.map((c) => c.id)).toEqual([comite]);
    await expect(campagnes.lireCampagne(comite)).resolves.toMatchObject({
      ok: true,
      campagne: { droits: { gerer: false, voirDestinataires: false, exporter: false } },
    });
    for (const id of [inscrits, brouillonComite]) {
      await expect(campagnes.lireCampagne(id)).resolves.toEqual({
        ok: false,
        erreurs: { _global: ["Campagne introuvable."] },
      });
    }
    await expect(
      campagnes.listerDestinatairesCampagne({ campagneId: comite }),
    ).resolves.toMatchObject({ ok: false });
    for (const action of [
      envois.annulerCampagne,
      envois.lancerCampagne,
      envois.reprendreEchecsCampagne,
    ]) {
      await expect(action({ campagneId: comite })).resolves.toMatchObject({ ok: false });
    }
    await expect(envois.envoyerEssaiCampagne(comite)).resolves.toMatchObject({ ok: false });
  });

  it("donne les lignes paginées et les statistiques à qui gère la campagne", async () => {
    await connecterAdmin();
    await compte();
    const id = await creer();
    await envois.lancerCampagne({ campagneId: id });
    await expect(
      campagnes.listerDestinatairesCampagne({ campagneId: id, parPage: 1 }),
    ).resolves.toMatchObject({ ok: true, total: 2, pages: 2 });
    await expect(campagnes.lireCampagne(id)).resolves.toMatchObject({
      campagne: { statistiques: { total: 2 }, parStatut: { ENVOYE: 2 } },
    });
  });
});

