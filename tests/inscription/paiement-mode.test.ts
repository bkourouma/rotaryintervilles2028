// Chaque mode de paiement ne montre que ce qui est réellement possible.
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BlocPaiement, OPTIONS_MOYEN } from "@/components/inscription/paiement/BlocPaiement";
import {
  affichagePaiement,
  annonceEnregistrement,
  modePaiement,
  reglementPossible,
  resteApresEnregistrement,
  RIEN_A_REGLER,
  type ModePaiement,
  type Reglement,
} from "@/components/inscription/paiement/mode";
import { lireModePaiement } from "@/components/inscription/paiement/modeServeur";
import { nomsEtapes } from "@/components/inscription/parcours/navigation";
import { texteSituation, type Situation } from "@/components/inscription/suivi/logique";
import { MOYENS_PAIEMENT } from "@/content/formules";
import type { CoordonneeReglement } from "@/content/reglement";
import { choisirPrestataire } from "@/server/paiement/configuration";
import { MOYENS_PAIEMENT as MOYENS, PRESTATAIRES } from "@/server/validation/constantes";

// Liste injectée : les valeurs fictives n’entrent jamais dans src/content/reglement.ts.
const injectees = vi.hoisted(() => [] as CoordonneeReglement[]);
vi.mock("@/content/reglement", () => ({ coordonneesReglement: injectees }));
vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/server/actions/paiement", () => ({
  demarrerPaiement: vi.fn(),
  declarerPaiement: vi.fn(),
}));

const FICTIVES: CoordonneeReglement[] = [
  {
    moyen: "WAVE",
    intitule: "Wave",
    identifiant: "07 00 00 00 00",
    beneficiaire: "Titulaire Exemple",
  },
  {
    moyen: "VIREMENT",
    intitule: "Compte d’essai",
    identifiant: "XX00 0000 0000",
    beneficiaire: "Association Exemple",
  },
];
const EN_ATTENTE: Situation[] = ["attente", "ouvert", "echec", "refuse"];
const REGLEMENTS: Reglement[] = ["en-ligne", "coordonnees", "a-venir"];

const texte = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/[\u00A0\u202F\s]+/g, " ");
function bloc(mode: ModePaiement, genre: "dossier" | "club" = "dossier") {
  const props = {
    mode,
    genre,
    reference: "DAL-TEST2345",
    email: "testeur@example.test",
    montantFcfa: 70_000,
    onStatut: () => {},
  };
  return renderToStaticMarkup(
    createElement(BlocPaiement as ComponentType<typeof props>, props),
  );
}

beforeEach(() => void injectees.splice(0));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("mode transmis au navigateur", () => {
  it("ne porte jamais le nom du prestataire", () => {
    expect(PRESTATAIRES.map((p) => [p, modePaiement(p)])).toEqual([
      ["SIMULATION", "en-ligne"],
      ["DECLARE", "declare"],
      ["CINETPAY", "en-ligne"],
      ["PAYSECUREHUB", "en-ligne"],
    ]);
  });

  it.each([
    ["development", "simulation", "en-ligne"],
    ["development", "declare", "declare"],
    ["production", "", "declare"],
    // Clés marchandes absentes : le serveur retombe sur la déclaration.
    ["production", "cinetpay", "declare"],
    ["production", "paysecurehub", "declare"],
    ["production", "simulation", "declare"],
  ])("%s, PAYMENT_PROVIDER=%s : %s", async (environnement, valeur, attendu) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("NODE_ENV", environnement);
    vi.stubEnv("PAYMENT_PROVIDER", valeur);
    vi.stubEnv("CINETPAY_API_KEY", "");
    vi.stubEnv("PAYSECUREHUB_API_KEY", "");
    expect(modePaiement(choisirPrestataire())).toBe(attendu);
    expect(await lireModePaiement()).toBe(attendu);
  });
});

describe("affichage par mode", () => {
  it("en ligne et simulation : moyens acceptés, sans déclaration ni coordonnées", () => {
    for (const prestataire of ["CINETPAY", "SIMULATION"] as const) {
      // Des coordonnées renseignées ne changent rien quand le paiement en ligne est ouvert.
      expect(affichagePaiement(modePaiement(prestataire), "dossier", FICTIVES)).toEqual({
        montant: "Montant à régler",
        consigne: null,
        moyensEnLigne: `Moyens acceptés : ${MOYENS_PAIEMENT}.`,
        coordonnees: [],
        declaration: null,
      });
    }
  });

  it("déclaré sans coordonnées : rien à payer, mais une déclaration possible", () => {
    const affichage = affichagePaiement("declare", "dossier", []);
    expect(affichage.montant).toBe("Montant de l’inscription");
    expect(affichage.moyensEnLigne).toBeNull();
    expect(affichage.coordonnees).toEqual([]);
    expect(affichage.consigne).toContain("Le comité vous communiquera");
    expect(affichage.consigne).toContain("Conservez votre référence");
    expect(affichage.declaration).toContain("virement");
    expect(affichagePaiement("declare", "club", []).montant).toBe("Cotisation du club");
  });

  it("déclaré avec coordonnées : elles sont transmises, avec la référence à rappeler", () => {
    const affichage = affichagePaiement("declare", "club", FICTIVES);
    expect(affichage.montant).toBe("Cotisation à régler");
    expect(affichage.moyensEnLigne).toBeNull();
    expect(affichage.coordonnees).toEqual(FICTIVES);
    expect(affichage.consigne).toContain("en rappelant votre référence");
    expect(affichage.declaration).toContain("virement");
  });

  it("le contenu livré ne contient aucune coordonnée", async () => {
    const livre = await vi.importActual<typeof import("@/content/reglement")>("@/content/reglement");
    expect(livre.coordonneesReglement).toEqual([]);
  });
});

describe("bloc de paiement rendu", () => {
  it("en ligne : un bouton de paiement, pas de déclaration", () => {
    const html = texte(bloc("en-ligne"));
    expect(html).toContain("Continuer vers le paiement");
    expect(html).toContain(MOYENS_PAIEMENT);
    expect(html).not.toContain("J’ai déjà payé");
  });

  it("déclaré sans coordonnées : ni bouton de paiement ni moyens en ligne", () => {
    const html = texte(bloc("declare"));
    expect(html).not.toMatch(/Continuer vers le paiement|Moyens acceptés|Mobile Money|Orange|carte/i);
    expect(html).toContain("Le comité vous communiquera les coordonnées de règlement.");
    expect(html).toContain("J’ai déjà payé");
    expect(html).not.toContain("suivi");
  });

  it("déclaré avec coordonnées : montant, référence et chaque compte", () => {
    injectees.push(...FICTIVES);
    const html = texte(bloc("declare"));
    expect(html).toContain("70 000 FCFA");
    expect(html).toContain("Référence à rappeler DAL-TEST2345");
    for (const { intitule, identifiant, beneficiaire } of FICTIVES) {
      expect(html).toContain(intitule);
      expect(html).toContain(identifiant);
      expect(html).toContain(`Bénéficiaire : ${beneficiaire}`);
    }
    expect(html).toContain("Virement bancaire");
    expect(html).not.toMatch(/Continuer vers le paiement|Moyens acceptés|vous communiquera/);
    expect(html).toContain("J’ai déjà payé");
  });
});

describe("textes cohérents d’un écran à l’autre", () => {
  it("rien à payer : aucun texte ne demande de payer", () => {
    const reglement = reglementPossible("declare", []);
    expect(reglement).toBe("a-venir");
    for (const genre of ["dossier", "club"] as const) {
      expect(resteApresEnregistrement(reglement, genre)).toBe(RIEN_A_REGLER);
    }
    expect(nomsEtapes(reglement)).not.toContain("Paiement");
    expect(annonceEnregistrement(reglement)).not.toContain("puis vient le paiement");
    expect(texteSituation("attente", reglement).suite).toContain(RIEN_A_REGLER);
    for (const etat of EN_ATTENTE) {
      expect(texteSituation(etat, reglement).suite).not.toMatch(
        /Réglez|reprenez|reprendre le paiement|coordonnées ci-dessous|en ligne/,
      );
    }
  });

  it("coordonnées connues : on y renvoie, jamais au paiement en ligne", () => {
    for (const etat of ["attente", "ouvert", "echec"] as const) {
      const { suite } = texteSituation(etat, "coordonnees");
      expect(suite).toContain("ci-dessous");
      expect(suite).not.toMatch(/reprenez|reprendre le paiement|rien à régler/);
    }
  });

  it("paiement en ligne : ni coordonnées ni « J’ai déjà payé »", () => {
    expect(reglementPossible("en-ligne", FICTIVES)).toBe("en-ligne");
    expect(nomsEtapes("en-ligne")).toContain("Paiement");
    for (const etat of EN_ATTENTE) {
      expect(texteSituation(etat, "en-ligne").suite).not.toMatch(/coordonnées|J’ai déjà payé/);
    }
  });

  it("aucun texte ne renvoie au suivi ni ne promet un e-mail", () => {
    for (const reglement of REGLEMENTS) {
      for (const etat of [...EN_ATTENTE, "paye", "verification", "annule"] as const) {
        const { titre, suite } = texteSituation(etat, reglement);
        expect(titre && suite).toBeTruthy();
        expect(suite).not.toMatch(/par le suivi|e-mail|courriel/i);
      }
    }
  });
});

describe("déclaration d’un paiement", () => {
  it("ne propose pas la carte bancaire parmi les moyens", () => {
    const valeurs = OPTIONS_MOYEN.map((option) => option.valeur);
    expect(valeurs).not.toContain("CARTE");
    expect(valeurs).toEqual(MOYENS.filter((moyen) => moyen !== "CARTE"));
  });
});
