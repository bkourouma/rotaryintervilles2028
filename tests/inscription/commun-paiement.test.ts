import { describe, expect, it } from "vitest";

import {
  adresseRetour,
  creerVerrou,
  erreursDeclaration,
  regrouperErreurs,
  suiteDemarrage,
  textesConfirmation,
  type StatutConfirme,
} from "@/components/inscription/paiement/logique";
import { STATUTS_DOSSIER } from "@/server/validation/constantes";

const STATUTS_CONFIRMES = STATUTS_DOSSIER.filter(
  (statut): statut is StatutConfirme => statut !== "EN_ATTENTE_PAIEMENT",
);

const base = { ok: true as const, reference: "DAL-TEST2345", montantFcfa: 70_000 };

describe("suiteDemarrage", () => {
  it("couvre les quatre étapes", () => {
    expect(
      suiteDemarrage({ ...base, etape: "redirection", url: "/x", prestataire: "SIMULATION" }),
    ).toEqual({ type: "redirection", url: "/x", montantFcfa: 70_000 });
    expect(suiteDemarrage({ ...base, etape: "declaration" })).toEqual({
      type: "declaration",
      montantFcfa: 70_000,
    });
    expect(suiteDemarrage({ ...base, etape: "confirme" })).toMatchObject({ statut: "PAYE" });
    expect(suiteDemarrage({ ...base, etape: "verification" })).toMatchObject({
      statut: "PAIEMENT_A_VERIFIER",
    });
  });

  it("transmet les erreurs", () => {
    const erreurs = { _global: ["Trop de demandes."] };
    expect(suiteDemarrage({ ok: false, erreurs })).toEqual({ type: "erreur", erreurs });
  });
});

describe("déclaration", () => {
  const saisie = {
    reference: "DAL-TEST2345",
    email: "testeur@example.test",
    moyen: "WAVE",
    referenceTransaction: "TEST-0001",
  };

  it("accepte une saisie complète", () => {
    expect(erreursDeclaration(saisie)).toBeNull();
  });

  it("signale chaque champ vide", () => {
    const erreurs = erreursDeclaration({ ...saisie, moyen: null, referenceTransaction: "" });
    expect(erreurs).toEqual({
      moyen: ["Ce champ est obligatoire."],
      referenceTransaction: ["Ce champ est obligatoire."],
    });
  });

  it("remonte en erreur générale ce qui n’a pas de champ à l’écran", () => {
    expect(erreursDeclaration({ ...saisie, email: "x" })).toHaveProperty("_global");
    expect(regrouperErreurs({ email: ["a"], _global: ["b"], moyen: ["c"] }, ["moyen"])).toEqual({
      _global: ["a", "b"],
      moyen: ["c"],
    });
  });
});

describe("verrou et adresse", () => {
  it("bloque le second clic jusqu’à la libération", () => {
    const verrou = creerVerrou();
    expect(verrou.prendre()).toBe(true);
    expect(verrou.prendre()).toBe(false);
    verrou.rendre();
    expect(verrou.prendre()).toBe(true);
  });

  it("construit une adresse de retour sans donnée personnelle", () => {
    expect(adresseRetour("DAL-TEST2345", "echec")).toBe(
      "/inscription/paiement/retour?reference=DAL-TEST2345&issue=echec",
    );
  });
});

describe("textesConfirmation", () => {
  it("a un texte pour chaque statut confirmé, sans promesse d’e-mail", () => {
    for (const genre of ["dossier", "club"] as const) {
      for (const statut of STATUTS_CONFIRMES) {
        const { titre, fait, reste } = textesConfirmation(genre, statut);
        expect(titre && fait && reste).toBeTruthy();
        expect(`${titre} ${fait} ${reste}`).not.toMatch(/e-mail|courriel/i);
      }
    }
  });
});
