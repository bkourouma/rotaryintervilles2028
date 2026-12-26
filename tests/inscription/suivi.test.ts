import { describe, expect, it } from "vitest";

import {
  appliquerFormule,
  issueUrl,
  lireRecherche,
  motifEchec,
  paiementsUtiles,
  referenceUrl,
  situation,
  suiteRetour,
  texteSituation,
} from "@/components/inscription/suivi/logique";
import type { VueDossier } from "@/server/inscriptions/recherche";
import type { StatutPaiement } from "@/server/validation/constantes";

const paiement = (statut: StatutPaiement, motifRefus: string | null = null) => ({
  statut,
  motifRefus,
  moyen: null,
  referenceDeclaree: null,
  date: new Date(0),
});

const participant = (id: string, tarifFcfa: number) => ({
  id,
  nom: "Exemple",
  prenoms: "Testeur",
  qualite: "ROTARIEN" as const,
  formule: "SIMPLE" as const,
  tarifFcfa,
  tailleTshirt: "M" as const,
  jourArrivee: "JEUDI" as const,
  modeTransport: "AUTRE" as const,
  hebergement: "NON_DECIDE" as const,
  besoinNavette: false,
  sortieAgroforesterie: false,
  apresMidiBogats: false,
});

const dossier: VueDossier = {
  genre: "dossier",
  reference: "DAL-TEST2345",
  type: "GROUPE",
  payeurNom: "Exemple",
  payeurPrenoms: "Testeur",
  statut: "EN_ATTENTE_PAIEMENT",
  montantTotalFcfa: 50_000,
  participants: [participant("a", 25_000), participant("b", 25_000)],
  paiements: [paiement("INITIE")],
};

describe("recherche", () => {
  it("normalise la référence et l’adresse", () => {
    expect(
      lireRecherche({ reference: " dal-test2345 ", email: " Testeur@Example.test " }),
    ).toEqual({ donnees: { reference: "DAL-TEST2345", email: "testeur@example.test" } });
  });

  it("signale chaque champ", () => {
    const lu = lireRecherche({ reference: "", email: "rien" });
    expect("erreurs" in lu && Object.keys(lu.erreurs).sort()).toEqual(["email", "reference"]);
  });

  it("n’accepte de l’URL qu’une référence plausible et une issue connue", () => {
    expect(referenceUrl("clb-test2345")).toBe("CLB-TEST2345");
    expect(referenceUrl("a@example.test")).toBe("");
    expect(referenceUrl(["DAL-A", "DAL-B"])).toBe("");
    expect(issueUrl("succes")).toBe("succes");
    expect(issueUrl("paye")).toBeNull();
  });
});

describe("situation", () => {
  it("suit le statut de la base avant le dernier paiement", () => {
    const echoue = [paiement("ECHOUE")];
    expect(situation({ statut: "PAYE", paiements: echoue })).toBe("paye");
    expect(situation({ statut: "PAIEMENT_A_VERIFIER", paiements: echoue })).toBe("verification");
    expect(situation({ statut: "ANNULE", paiements: echoue })).toBe("annule");
  });

  it("précise un dossier à payer d’après le paiement le plus récent", () => {
    const statut = "EN_ATTENTE_PAIEMENT";
    expect(situation({ statut, paiements: [] })).toBe("attente");
    expect(situation({ statut, paiements: [paiement("INITIE")] })).toBe("ouvert");
    expect(situation({ statut, paiements: [paiement("ECHOUE")] })).toBe("echec");
    expect(situation({ statut, paiements: [paiement("ANNULE"), paiement("ECHOUE")] })).toBe(
      "attente",
    );
  });

  it("donne le motif du dernier échec seulement", () => {
    expect(motifEchec("echec", [paiement("ECHOUE", "Motif d’exemple.")])).toBe("Motif d’exemple.");
    expect(motifEchec("echec", [paiement("INITIE"), paiement("ECHOUE", "Ancien.")])).toBeNull();
  });

  it("ne montre le motif que pour un échec ou un refus", () => {
    const echoue = [paiement("ECHOUE", "Motif d’exemple.")];
    for (const etat of ["echec", "refuse"] as const) {
      expect(motifEchec(etat, echoue)).toBe("Motif d’exemple.");
    }
    for (const etat of ["paye", "verification", "annule", "attente", "ouvert"] as const) {
      expect(motifEchec(etat, echoue)).toBeNull();
    }
  });

  it("titre « Inscription enregistrée » seulement sans rien à régler ni paiement ouvert", () => {
    expect(texteSituation("attente", "a-venir").titre).toBe("Inscription enregistrée");
    for (const reglement of ["en-ligne", "coordonnees"] as const) {
      expect(texteSituation("attente", reglement).titre).toBe("Paiement en attente");
    }
    expect(texteSituation("ouvert", "a-venir").titre).toBe("Paiement en attente");
  });

  it("distingue un versement déclaré que le comité n’a pas validé", () => {
    const refuse = { ...paiement("ECHOUE"), referenceDeclaree: "TEST-0001" };
    expect(situation({ statut: "EN_ATTENTE_PAIEMENT", paiements: [refuse] })).toBe("refuse");
  });

  it("met en garde contre un second débit après un retour annoncé réussi", () => {
    const remplace = [paiement("ANNULE")];
    const suite = (etat: "attente" | "ouvert" | "echec") => texteSituation(etat, "en-ligne").suite;
    expect(suiteRetour("attente", "succes", "en-ligne", remplace)).toBe(suite("ouvert"));
    expect(suiteRetour("attente", null, "en-ligne", remplace)).toBe(suite("attente"));
    expect(suiteRetour("echec", "succes", "en-ligne", [paiement("ECHOUE")])).toBe(suite("echec"));
  });

  it.each(["en-ligne", "coordonnees", "a-venir"] as const)(
    "%s : n’affirme aucun paiement quand la base n’en contient pas",
    (reglement) => {
      const suite = suiteRetour("attente", "succes", reglement, []);
      expect(suite).not.toContain("Un paiement a été ouvert");
      expect(suite).toContain("Aucun paiement n’est enregistré");
      expect(suite).toContain("ne payez pas une seconde fois");
    },
  );

  it("écarte les paiements annulés de l’historique", () => {
    expect(paiementsUtiles([paiement("ANNULE"), paiement("ECHOUE")])).toHaveLength(1);
  });
});

describe("changement de formule", () => {
  it("reprend le total du serveur et annule les paiements ouverts", () => {
    const suivant = appliquerFormule(dossier, "b", "PACK_GALA", 95_000) as VueDossier;
    expect(suivant.montantTotalFcfa).toBe(95_000);
    expect(suivant.participants.map((p) => [p.formule, p.tarifFcfa])).toEqual([
      ["SIMPLE", 25_000],
      ["PACK_GALA", 70_000],
    ]);
    expect(suivant.paiements[0].statut).toBe("ANNULE");
  });

  it("garde les paiements si la formule ne change pas", () => {
    const suivant = appliquerFormule(dossier, "a", "SIMPLE", 50_000);
    expect(suivant.paiements[0].statut).toBe("INITIE");
  });
});
