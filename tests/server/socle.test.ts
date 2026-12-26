import { FICHIER_BASE_TEST, viderBase } from "./helpers/base";

import { realpathSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as enums from "@/generated/prisma/enums";
import {
  definirMailer,
  envoyerConfirmationInscription,
  envoyerConfirmationPaiement,
  mailerConsole,
  type Courriel,
} from "@/server/courriels";
import { db } from "@/server/db";
import { trouverCible } from "@/server/inscriptions/cible";
import { journaliser } from "@/server/journal";
import {
  avecReferenceUnique,
  genererReferenceClub,
  genererReferenceDossier,
  genererTransactionId,
} from "@/server/reference";
import * as constantes from "@/server/validation/constantes";

beforeEach(viderBase);

function creerDossier(reference: string) {
  return db.dossierInscription.create({
    data: {
      reference,
      type: "INDIVIDUELLE",
      payeurNom: "Essai",
      payeurPrenoms: "Payeur",
      payeurEmail: "payeur@example.test",
      payeurTelephone: "+2250700000002",
      montantTotalFcfa: 70_000,
    },
  });
}

describe("base de test", () => {
  it("écrit dans le fichier temporaire et non dans dev.db", async () => {
    expect(process.env.DATABASE_URL).not.toContain("dev.db");
    const bases = await db.$queryRawUnsafe<{ file: string }[]>("PRAGMA database_list");
    expect(realpathSync.native(bases[0].file)).toBe(
      realpathSync.native(FICHIER_BASE_TEST),
    );
  });
});

describe("références", () => {
  it("suit le format sans caractères ambigus", () => {
    for (let i = 0; i < 200; i++) {
      expect(genererReferenceDossier()).toMatch(/^DAL-[2-9A-HJKMNP-Z]{8}$/);
      expect(genererReferenceClub()).toMatch(/^CLB-[2-9A-HJKMNP-Z]{8}$/);
    }
    expect(genererTransactionId()).toMatch(/^[0-9A-F]{32}$/);
    expect(genererTransactionId()).not.toBe(genererTransactionId());
  });

  it("réessaie après une collision d'unicité", async () => {
    await creerDossier("DAL-22222222");
    const references = ["DAL-22222222", "DAL-33333333"];
    const cree = await avecReferenceUnique(() => references.shift()!, creerDossier);
    expect(cree.reference).toBe("DAL-33333333");
    await expect(
      avecReferenceUnique(() => "DAL-22222222", creerDossier, 2),
    ).rejects.toMatchObject({ code: "P2002" });
  });
});

describe("trouverCible", () => {
  it("retrouve un dossier sans tenir compte de la casse", async () => {
    const d = await creerDossier("DAL-44444444");
    await expect(
      trouverCible(" dal-44444444 ", "PAYEUR@Example.test"),
    ).resolves.toEqual({
      genre: "dossier",
      id: d.id,
      reference: "DAL-44444444",
      email: "payeur@example.test",
      nom: "Essai",
      prenoms: "Payeur",
      telephone: "+2250700000002",
      montantFcfa: 70_000,
      statut: "EN_ATTENTE_PAIEMENT",
    });
    await expect(trouverCible("DAL-44444444", "autre@example.test")).resolves.toBeNull();
    await expect(trouverCible("DAL-55555555", "payeur@example.test")).resolves.toBeNull();
  });

  it("retrouve une inscription de club par l'e-mail du contact", async () => {
    await db.inscriptionClub.create({
      data: {
        reference: "CLB-44444444",
        nomClub: "Club Fictif",
        ville: "Ville Fictive",
        contactNom: "Essai",
        contactPrenoms: "Contact",
        contactFonction: "Secrétaire",
        contactEmail: "contact@example.test",
        contactTelephone: "+2250700000003",
        montantFcfa: 200_000,
      },
    });
    await expect(
      trouverCible("CLB-44444444", "contact@example.test"),
    ).resolves.toMatchObject({ genre: "club", montantFcfa: 200_000 });
  });
});

describe("journal", () => {
  it("écrit une entrée, y compris dans une transaction", async () => {
    await journaliser({ acteur: "test", action: "essai", cible: "a" });
    await db.$transaction((tx) =>
      journaliser({ acteur: "test", action: "essai", cible: "b", details: "d" }, tx),
    );
    expect(await db.journalAudit.count()).toBe(2);
  });
});

describe("courriels", () => {
  const donnees = {
    reference: "DAL-44444444",
    email: "payeur@example.test",
    prenoms: "Payeur",
    nom: "Essai",
    montantFcfa: 70_000,
  };

  it("envoie les confirmations en français", async () => {
    const envoyes: Courriel[] = [];
    definirMailer({ envoyer: async (c) => void envoyes.push(c) });
    await envoyerConfirmationInscription(donnees);
    await envoyerConfirmationPaiement(donnees);
    expect(envoyes).toHaveLength(2);
    for (const courriel of envoyes) {
      expect(courriel.a).toBe(donnees.email);
      expect(courriel.texte).toContain(donnees.reference);
      expect(courriel.texte).toContain("70\u202F000\u00A0FCFA");
    }
    definirMailer(mailerConsole);
  });

  it("ne lève jamais", async () => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => {});
    definirMailer({
      envoyer: async () => {
        throw new Error("panne fictive");
      },
    });
    await expect(envoyerConfirmationPaiement(donnees)).resolves.toBeUndefined();
    expect(journal).toHaveBeenCalledOnce();
    journal.mockRestore();
    definirMailer(mailerConsole);
  });
});

describe("constantes", () => {
  it.each([
    ["TypeDossier", constantes.TYPES_DOSSIER, constantes.LIBELLES_TYPE_DOSSIER],
    ["StatutDossier", constantes.STATUTS_DOSSIER, constantes.LIBELLES_STATUT_DOSSIER],
    ["StatutPaiement", constantes.STATUTS_PAIEMENT, constantes.LIBELLES_STATUT_PAIEMENT],
    ["Qualite", constantes.QUALITES, constantes.LIBELLES_QUALITE],
    ["CodeFormule", constantes.CODES_FORMULE, constantes.LIBELLES_CODE_FORMULE],
    ["TailleTshirt", constantes.TAILLES_TSHIRT, constantes.LIBELLES_TAILLE_TSHIRT],
    ["JourArrivee", constantes.JOURS_ARRIVEE, constantes.LIBELLES_JOUR_ARRIVEE],
    ["ModeTransport", constantes.MODES_TRANSPORT, constantes.LIBELLES_MODE_TRANSPORT],
    ["Hebergement", constantes.HEBERGEMENTS, constantes.LIBELLES_HEBERGEMENT],
    ["MoyenPaiement", constantes.MOYENS_PAIEMENT, constantes.LIBELLES_MOYEN_PAIEMENT],
    ["Prestataire", constantes.PRESTATAIRES, constantes.LIBELLES_PRESTATAIRE],
    ["FormatInteret", constantes.FORMATS_INTERET, constantes.LIBELLES_FORMAT_INTERET],
    ["RoleComite", constantes.ROLES_COMITE, constantes.LIBELLES_ROLE_COMITE],
  ] as const)("%s concorde avec Prisma", (nom, valeurs, libelles) => {
    expect([...valeurs]).toEqual(Object.values(enums[nom]));
    expect(Object.keys(libelles).sort()).toEqual([...valeurs].sort());
  });

  it("couvre tous les enums Prisma", async () => {
    // Chaque enum Prisma doit avoir, dans un module de constantes, la liste de ses valeurs.
    const modules = [
      constantes,
      await import("@/server/projet/constantes"),
      await import("@/server/documents/constantes"),
      await import("@/server/sponsors/constantes"),
      await import("@/server/budget/constantes"),
      await import("@/server/communication/constantes"),
      await import("@/server/profils/constantes"),
    ];
    const listes = modules
      .flatMap((module) => Object.values(module) as unknown[])
      .filter(Array.isArray)
      .map((valeurs) => valeurs.join());
    const sansListe = Object.entries(enums)
      .filter(([, valeurs]) => !listes.includes(Object.values(valeurs).join()))
      .map(([nom]) => nom);
    expect(sansListe).toEqual([]);
  });
});
