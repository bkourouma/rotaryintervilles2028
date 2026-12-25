import { club, dossier, viderBase } from "./helpers/base";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { creerInscriptionClub } from "@/server/actions/club";
import {
  changerFormule,
  creerDossier,
  retrouverInscription,
} from "@/server/actions/inscription";
import {
  envoyerDemandePartenariat,
  envoyerMessageContact,
} from "@/server/actions/messages";
import { declarerPaiement, demarrerPaiement } from "@/server/actions/paiement";
import { definirMailer, mailerConsole } from "@/server/courriels";
import { db } from "@/server/db";
import {
  compter,
  FACTEUR_ADRESSE_INCONNUE,
  FENETRE_MS,
  MAX_COMPTEURS,
  nombreDeCompteurs,
  reinitialiserDebit,
  SEUILS,
  type Categorie,
} from "@/server/debit";
import type { Resultat } from "@/server/types";

const requete = vi.hoisted(() => ({
  transmise: null as string | null,
  erreur: null as string | null,
}));

vi.mock("next/headers", () => ({
  headers: async () => {
    if (requete.erreur) throw new Error(requete.erreur);
    return new Headers(
      requete.transmise ? { "x-forwarded-for": requete.transmise } : {},
    );
  },
}));

const contact = {
  nom: "Essai",
  prenoms: "Visiteur Fictif",
  email: "visiteur@example.test",
  sujet: "Question fictive",
  message: "Ceci est un message de test.",
};

const partenariat = {
  organisation: "Organisation Fictive",
  nomContact: "Contact Fictif",
  email: "contact@example.test",
  telephone: "0700000004",
  formatInteret: "STAND_VILLAGE",
  message: "Ceci est une demande de test.",
};

const acces = { reference: "DAL-AAAA-AAAA", email: "inconnu@example.test" };

beforeEach(async () => {
  await viderBase();
  reinitialiserDebit();
  requete.transmise = "203.0.113.5";
  requete.erreur = null;
  definirMailer({ async envoyer() {} });
});

afterEach(() => {
  definirMailer(mailerConsole);
  vi.useRealTimers();
});

const estLimite = (resultat: Resultat) =>
  !resultat.ok && /patienter/.test(resultat.erreurs._global?.join(" ") ?? "");

async function repeter(fois: number, action: () => Promise<Resultat>) {
  for (let i = 0; i < fois; i += 1) expect(estLimite(await action())).toBe(false);
}

const envoyer = () => envoyerMessageContact(contact);

describe("limitation de débit", () => {
  it("refuse au-delà du seuil, sans exécuter le service", async () => {
    await repeter(SEUILS.contact, envoyer);
    await expect(envoyer()).resolves.toEqual({
      ok: false,
      erreurs: { _global: [expect.stringContaining("patienter 10 minutes")] },
    });
    expect(await db.contactMessage.count()).toBe(SEUILS.contact);
  });

  it("compte séparément les clients et les usages", async () => {
    await repeter(SEUILS.contact, envoyer);
    expect(estLimite(await envoyerDemandePartenariat(partenariat))).toBe(false);
    requete.transmise = "203.0.113.6";
    expect(await envoyer()).toEqual({ ok: true });
  });

  it("libère le client quand la fenêtre glisse", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: 0 });
    await repeter(1, envoyer);
    vi.setSystemTime(FENETRE_MS / 2);
    await repeter(SEUILS.contact - 1, envoyer);
    expect(estLimite(await envoyer())).toBe(true);

    // Seule la première demande est sortie de la fenêtre.
    vi.setSystemTime(FENETRE_MS);
    await repeter(1, envoyer);
    expect(estLimite(await envoyer())).toBe(true);

    vi.setSystemTime(2 * FENETRE_MS);
    await repeter(SEUILS.contact, envoyer);
  });

  it("ignore les adresses ajoutées par le client en tête de x-forwarded-for", async () => {
    let numero = 0;
    const usurper = () => {
      requete.transmise = `198.51.100.${(numero += 1)}, 203.0.113.5`;
      return envoyer();
    };
    await repeter(SEUILS.contact, usurper);
    expect(estLimite(await usurper())).toBe(true);
  });

  it("accorde un seau commun plus large aux adresses inconnues", async () => {
    requete.transmise = null;
    await repeter(SEUILS.contact * FACTEUR_ADRESSE_INCONNUE, envoyer);
    requete.transmise = "10.0.0.1";
    expect(estLimite(await envoyer())).toBe(true);
  });

  it("ne limite pas hors d'une requête Next", async () => {
    requete.erreur = "`headers` was called outside a request scope.";
    await repeter(SEUILS.contact + 1, envoyer);
    expect(nombreDeCompteurs()).toBe(0);
  });

  it("n'exécute pas le service si les en-têtes échouent pour une autre raison", async () => {
    requete.erreur = "panne fictive";
    const journal = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await envoyer()).ok).toBe(false);
    expect(await db.contactMessage.count()).toBe(0);
    journal.mockRestore();
  });

  const actions: [Categorie, () => Promise<Resultat>][] = [
    ["dossier", () => creerDossier(dossier())],
    ["club", () => creerInscriptionClub(club())],
    ["suivi", () => retrouverInscription(acces)],
    ["formule", () => changerFormule({ ...acces, participantId: "x", formule: "SIMPLE" })],
    ["contact", envoyer],
    ["partenariat", () => envoyerDemandePartenariat(partenariat)],
    ["demarragePaiement", () => demarrerPaiement(acces)],
    [
      "declarationPaiement",
      () =>
        declarerPaiement({ ...acces, moyen: "VIREMENT", referenceTransaction: "VIR 1" }),
    ],
  ];

  it.each(actions)("limite l'action de la catégorie %s", async (categorie, action) => {
    for (let i = 0; i < SEUILS[categorie]; i += 1) compter(categorie, "203.0.113.5");
    expect(estLimite(await action())).toBe(true);

    // Une entrée valide est bien comptée par l'action elle-même.
    reinitialiserDebit();
    expect(estLimite(await action())).toBe(false);
    expect(nombreDeCompteurs()).toBe(1);
  });

  it("borne le nombre de compteurs et purge les expirés", () => {
    vi.useFakeTimers({ toFake: ["Date"], now: 0 });
    for (let i = 0; i < MAX_COMPTEURS + 10; i += 1) compter("suivi", `client-${i}`);
    expect(nombreDeCompteurs()).toBe(MAX_COMPTEURS);

    vi.setSystemTime(FENETRE_MS);
    compter("suivi", "nouveau");
    expect(nombreDeCompteurs()).toBe(1);
  });
});
