import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { FAITS_COMPTES } from "@/components/admin/comptes/faits";
import { FAITS_INSCRIPTIONS } from "@/components/admin/faitsInscriptions";
import {
  accorder,
  apostrophes,
  formatDate,
  formatDateHeure,
  formatMoyen,
  formatTelephone,
  neutraliser,
} from "@/components/admin/format";
import { detailLisible } from "@/components/admin/historique/traduction";
import { PRESTATAIRE_NON_CONFIGURE } from "@/server/paiement/comite";
import { analyserMontants, montantsConcordants } from "@/components/admin/montants";
import {
  cheminRetour,
  construireLien,
  lienInscription,
  lireChoix,
  lirePage,
  lireReference,
  lireTexte,
} from "@/components/admin/url";
import { LienTelephone } from "@/components/admin/Valeurs";

const NB = "\u00A0";

describe("dates", () => {
  it("donne l’heure de Daloa, quel que soit le fuseau du serveur", () => {
    expect(formatDateHeure(new Date("2027-03-03T14:05:00+05:00"))).toBe(
      `3${NB}mars 2027 à${NB}09${NB}h${NB}05`,
    );
  });

  it("garde le jour de Daloa autour de minuit", () => {
    expect(formatDate(new Date("2027-03-02T23:59:00Z"))).toBe(`2${NB}mars 2027`);
    expect(formatDateHeure(new Date("2027-03-03T00:00:00Z"))).toBe(
      `3${NB}mars 2027 à${NB}00${NB}h${NB}00`,
    );
  });

  it("écrit le premier du mois en ordinal", () => {
    expect(formatDate(new Date("2027-08-01T12:00:00Z"))).toBe(`1er${NB}août 2027`);
  });
});

describe("textes", () => {
  it.each([
    ["+2250700000000", "+225 07 00 00 00 00"],
    ["+33600000000", "+33 6 00 00 00 00"],
    ["+221700000000", "+221 700 00 00 00"],
    ["+22370000000", "+223 70 00 00 00"],
    ["+32400000000", "+32 400 00 00 00"],
    ["+12025550100", "+1 202 555 0100"],
    ["+999123456789012", "+999 12 34 56 78 90 12"],
  ])("groupe %s pour la lecture sans perdre un chiffre", (numero, affiche) => {
    expect(formatTelephone(numero)).toBe(affiche.replaceAll(" ", NB));
    expect(formatTelephone(numero).replaceAll(NB, "")).toBe(numero);
  });

  it("laisse intact ce qui n’est pas un numéro international", () => {
    for (const valeur of ["inattendu", "0700000000", "+33", ""]) {
      expect(formatTelephone(valeur)).toBe(valeur);
    }
  });

  it("garde le numéro enregistré dans le lien d’appel", () => {
    const lien = renderToStaticMarkup(LienTelephone({ numero: "+33600000000" }));
    expect(lien).toContain('href="tel:+33600000000"');
    expect(lien).toContain(["+33", "6", "00", "00", "00", "00"].join(NB));
  });

  it("nomme le moyen de paiement sans nommer le prestataire", () => {
    expect(formatMoyen("WAVE", "DECLARE")).toBe("Wave");
    expect(formatMoyen(null, "CINETPAY")).toBe("Paiement en ligne");
    expect(formatMoyen(null, "SIMULATION")).toBe("Paiement simulé (essai)");
    expect(formatMoyen("AUTRE_CHOSE", "DECLARE")).toBe("Non précisé");
  });

  it("accorde et pose les apostrophes typographiques", () => {
    expect(accorder(0, "paiement")).toBe(`0${NB}paiement`);
    expect(accorder(1, "paiement")).toBe(`1${NB}paiement`);
    expect(accorder(2, "paiement")).toBe(`2${NB}paiements`);
    expect(accorder(3, "dossier payé", "dossiers payés")).toBe(`3${NB}dossiers payés`);
    expect(apostrophes("L'inscription n'est pas payée")).toBe("L’inscription n’est pas payée");
  });
});

describe("plateforme de paiement", () => {
  it.each([
    ["CinetPay n'a pas communiqué le montant.", "Le prestataire n’a pas communiqué le montant."],
    ["Montant absent chez CINETPAY", "Montant absent chez le prestataire"],
    ["Échec. Cinetpay a refusé.", "Échec. Le prestataire a refusé."],
  ])("ne la nomme pas dans %j", (recu, affiche) => {
    expect(neutraliser(recu)).toBe(affiche);
  });

  it("la retire du message du moteur et du journal", () => {
    expect(neutraliser(PRESTATAIRE_NON_CONFIGURE)).not.toMatch(/cinet/i);
    const detail = detailLisible("PAIEMENT_ECHOUE", "CinetPay injoignable", {
      paiements: new Map(),
    });
    expect(detail).toBe("Le prestataire injoignable");
  });
});

describe("paramètres d’URL", () => {
  it("lit un texte : premier d’une liste, rogné, borné", () => {
    expect(lireTexte({ q: ["  a ", "b"] }, "q")).toBe("a");
    expect(lireTexte({ q: "x".repeat(300) }, "q", 100)).toHaveLength(100);
    expect(lireTexte({}, "q")).toBe("");
  });

  it("n’accepte qu’une valeur de la liste fermée", () => {
    const statuts = ["PAYE", "ANNULE"] as const;
    expect(lireChoix({ statut: "PAYE" }, "statut", statuts)).toBe("PAYE");
    expect(lireChoix({ statut: "paye" }, "statut", statuts)).toBeUndefined();
    expect(lireChoix({}, "statut", statuts)).toBeUndefined();
  });

  it.each([
    ["3", 3],
    [undefined, 1],
    ["0", 1],
    ["-2", 1],
    ["1.5", 1],
    ["1e3", 1],
    ["999999999", 1],
  ])("lit la page %j comme %d", (page, attendu) => {
    expect(lirePage({ page })).toBe(attendu);
  });

  it("construit un lien sans paramètre inutile", () => {
    expect(construireLien("/admin/paiements", { page: 1, statut: "", formule: null })).toBe(
      "/admin/paiements",
    );
    expect(construireLien("/admin/dossiers", { statut: "PAYE", page: 2 })).toBe(
      "/admin/dossiers?statut=PAYE&page=2",
    );
  });

  it("mène à la fiche du bon genre", () => {
    expect(lienInscription("DAL-ABCD2345")).toBe("/admin/dossiers/DAL-ABCD2345");
    expect(lienInscription("CLB-ABCD2345")).toBe("/admin/clubs/CLB-ABCD2345");
    expect(lireReference("DAL-ABCD2345")).toBe("DAL-ABCD2345");
    expect(lireReference("<b>DAL</b>")).toBeUndefined();
  });
});

describe("cheminRetour", () => {
  it.each([
    "https://ailleurs.example/admin",
    "//ailleurs.example",
    "/admin//ailleurs.example",
    "/admin/../inscription",
    "/administrateur",
    "/admin\\ailleurs",
    "",
    null,
    42,
  ])("ramène à l’accueil du comité depuis %j", (valeur) => {
    expect(cheminRetour(valeur)).toBe("/admin");
  });

  it("garde les filtres de listes fermées et la page", () => {
    expect(cheminRetour("/admin/clubs?statut=PAYE&page=3")).toBe("/admin/clubs?statut=PAYE&page=3");
  });

  it("retire les saisies libres et un ancien résultat", () => {
    expect(
      cheminRetour("/admin/dossiers?recherche=personne%40example.test&club=X&fait=a&ref=b#ancre"),
    ).toBe("/admin/dossiers");
  });

  it("suit la liste de paramètres du module, sans céder sur les saisies libres", () => {
    const parametres = ["page", "mois"];
    expect(cheminRetour("/admin/clubs?statut=PAYE&mois=2027-03&page=2", parametres)).toBe(
      "/admin/clubs?page=2&mois=2027-03",
    );
    expect(cheminRetour("/admin/clubs?mois=personne%40example.test", parametres)).toBe(
      "/admin/clubs",
    );
    expect(cheminRetour("//ailleurs.example?mois=2027-03", parametres)).toBe("/admin");
  });
});

describe("résultats annoncés", () => {
  it("n’emploie que des textes composés", () => {
    const faits = [...Object.values(FAITS_INSCRIPTIONS), ...Object.values(FAITS_COMPTES)];
    expect(faits).toHaveLength(14);
    for (const { titre, detail } of faits) {
      expect(titre + detail).not.toContain("'");
      expect(titre + detail).not.toMatch(/ [:;?!]/);
    }
  });
});

describe("montantsConcordants", () => {
  it.each([
    [70_000, 70_000, null, true],
    [70_000, 70_000, 70_000, true],
    [70_000, 40_000, null, false],
    [70_000, 70_000, 40_000, false],
    [70_000, 40_000, 70_000, false],
  ])("attendu %d, demandé %d, reçu %j : %s", (attendu, demande, recu, attendus) => {
    expect(montantsConcordants({ attendu, demande, recu })).toBe(attendus);
  });
});

describe("analyserMontants", () => {
  const ouverte = "PAIEMENT_A_VERIFIER";

  it.each([
    ["déclaration du bon montant", 70_000, 70_000, null, "a-rapprocher", 0, 70_000, true],
    ["montant reçu exact", 70_000, 70_000, 70_000, "conforme", 0, 70_000, true],
    ["montant reçu trop faible", 70_000, 70_000, 40_000, "insuffisant", 30_000, 40_000, false],
    ["montant demandé trop faible", 70_000, 40_000, null, "insuffisant", 30_000, 40_000, false],
    ["demande trop faible, reçu exact", 70_000, 40_000, 70_000, "insuffisant", 30_000, 70_000, false],
    ["montant reçu trop élevé", 70_000, 70_000, 75_000, "trop-percu", 5_000, 75_000, true],
  ] as const)("%s", (_cas, attendu, demande, recu, verdict, ecart, retenu, validable) => {
    expect(analyserMontants({ attendu, demande, recu }, ouverte)).toEqual({
      verdict,
      ecart,
      retenu,
      validable,
    });
  });

  it("laisse valider un versement en trop sur une inscription close", () => {
    const montants = { attendu: 25_000, demande: 25_000, recu: 10_000 };
    expect(analyserMontants(montants, "PAYE")).toMatchObject({
      verdict: "deja-payee",
      validable: true,
    });
    expect(analyserMontants(montants, "ANNULE")).toMatchObject({
      verdict: "annulee",
      validable: true,
    });
  });
});
