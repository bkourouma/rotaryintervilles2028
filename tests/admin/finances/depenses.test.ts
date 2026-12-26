import { readFileSync } from "node:fs";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MarqueDepense } from "@/components/admin/finances/etat";

import {
  attendApprobation,
  auteursDe,
  avertissementModification,
  empreinteDepense,
  filtrerDepenses,
  lienListeDepenses,
  lireFiltres,
  nombreFiltres,
  parcoursApprobation,
  raisonNonApprobation,
} from "@/components/admin/finances/depenses/logique";
import type { VueDepense } from "@/server/projet/budget/lectures";

const compte = (id: string) => ({ id, nom: `Compte ${id}` });
const LE = new Date("2027-03-03T14:05:00Z");

function depense(champs: Partial<VueDepense> = {}): VueDepense {
  return {
    id: "d1",
    ligneId: "l1",
    ligneLibelle: "Ligne fictive",
    commission: "transport",
    commissionNom: "Transport",
    libelle: "Dépense fictive",
    montantFcfa: 1500,
    date: "2027-03-10",
    beneficiaire: null,
    statut: "ENGAGEE",
    saisiePar: compte("auteur"),
    modifieePar: null,
    valideePar: null,
    valideeLe: null,
    approbations: [],
    approbationsRequises: 1,
    approbationsManquantes: 1,
    administrateurRequis: false,
    payeePar: null,
    payeeLe: null,
    annulation: null,
    createdAt: LE,
    droits: { modifier: false, supprimer: false, valider: false, payer: false, annuler: false },
    ...champs,
  };
}

const approbation = (id: string, annulee = false) => ({
  approbateur: compte(id),
  le: LE,
  annuleeLe: annulee ? LE : null,
  annuleePar: annulee ? compte("auteur") : null,
});

const profil = (id: string, role = "MEMBRE", tresorerie = false) =>
  ({ id, role, tresorerie }) as Parameters<typeof raisonNonApprobation>[1];

describe("filtres de la liste", () => {
  it("ne retient de l’adresse que des identifiants, des états et des jours valides", () => {
    const filtres = lireFiltres({
      commission: "inconnue",
      ligne: "a b",
      etat: "brouillon",
      du: "2027-02-30",
      au: "2027-03-31",
      auteur: "x@example.test",
      approuver: "oui",
    });
    expect(filtres).toEqual({
      commission: "",
      ligne: "",
      etat: "",
      du: "",
      au: "2027-03-31",
      auteur: "",
      aMoi: false,
    });
    expect(nombreFiltres(filtres)).toBe(1);
  });

  it("reconstruit l’adresse, page comprise", () => {
    expect(lienListeDepenses({ commission: "transport", aMoi: true }, 2)).toBe(
      "/admin/finances/depenses?commission=transport&approuver=moi&page=2",
    );
    expect(lienListeDepenses(lireFiltres({}))).toBe("/admin/finances/depenses");
  });

  const depenses = [
    depense({ id: "a", date: "2027-03-01" }),
    depense({ id: "b", date: "2027-03-31", saisiePar: compte("autre") }),
    // Annulée alors qu’elle était payée : l’annulation passe avant le statut.
    depense({
      id: "c",
      date: "2027-04-01",
      statut: "PAYEE",
      annulation: { par: compte("admin"), le: LE, motif: "Erreur de saisie" },
    }),
    depense({ id: "d", droits: { ...depense().droits, valider: true } }),
  ];
  const ids = (parametres: Record<string, string>) =>
    filtrerDepenses(depenses, lireFiltres(parametres)).map(({ id }) => id);

  it("filtre la période, bornes comprises, et l’auteur", () => {
    expect(ids({ du: "2027-03-01", au: "2027-03-31" })).toEqual(["a", "b", "d"]);
    expect(ids({ du: "2027-03-31" })).toEqual(["b", "c"]);
    expect(ids({ auteur: "autre" })).toEqual(["b"]);
  });

  it("filtre l’état et « à approuver par moi »", () => {
    expect(ids({ etat: "annulee" })).toEqual(["c"]);
    expect(ids({ etat: "payee" })).toEqual([]);
    expect(ids({ approuver: "moi" })).toEqual(["d"]);
  });

  it("liste les auteurs sans doublon", () => {
    expect(auteursDe(depenses).map(({ valeur }) => valeur)).toEqual(["auteur", "autre"]);
  });
});

describe("raison de non-approbation", () => {
  it("ne dit rien quand le compte peut approuver ou que rien n’est attendu", () => {
    const permise = depense({ droits: { ...depense().droits, valider: true } });
    expect(raisonNonApprobation(permise, profil("t", "MEMBRE", true))).toBeNull();
    expect(raisonNonApprobation(depense({ valideeLe: LE }), profil("auteur"))).toBeNull();
    expect(attendApprobation(depense({ statut: "PAYEE" }))).toBe(false);
  });

  it.each([
    [depense(), profil("auteur", "ADMINISTRATEUR"), "Vous avez saisi"],
    [depense({ modifieePar: compte("t") }), profil("t", "MEMBRE", true), "Vous avez modifié"],
    [
      depense({ approbations: [approbation("t")], administrateurRequis: true }),
      profil("t", "ADMINISTRATEUR"),
      "Vous avez déjà approuvé",
    ],
    [depense(), profil("m"), "n’est pas habilité"],
    [
      depense({ approbations: [approbation("x")], administrateurRequis: true }),
      profil("t", "MEMBRE", true),
      "réservée à un administrateur",
    ],
    // Modifiée plus tôt, puis par un autre : seul le moteur le sait encore.
    [depense({ modifieePar: compte("x") }), profil("t", "MEMBRE", true), "Vous avez modifié"],
  ])("explique le refus (%#)", (vue, qui, attendu) => {
    expect(raisonNonApprobation(vue, qui)).toContain(attendu);
  });
});

describe("parcours d’approbation", () => {
  it("dit qui, quand, si une seconde est requise et qui est attendu", () => {
    const parcours = parcoursApprobation(
      depense({
        approbations: [approbation("x", true), approbation("t")],
        approbationsRequises: 2,
        administrateurRequis: true,
      }),
      1000,
    );
    expect(parcours.etapes[0].annulee).toBe(true);
    expect(parcours.etapes[0].texte).toContain("Approbation par Compte x");
    expect(parcours.etapes[1].texte).toMatch(/^Première approbation par Compte t le 3\u00A0mars/);
    expect(parcours.seconde).toContain("oui, le montant dépasse le seuil");
    expect(parcours.attente).toContain("administrateur différent");
  });

  it("distingue l’absence de seuil, un montant sous le seuil et un seuil relevé", () => {
    expect(parcoursApprobation(depense(), null).seconde).toContain("aucun seuil");
    expect(parcoursApprobation(depense(), 2000).seconde).toContain("ne dépasse pas");
    const releve = parcoursApprobation(depense({ approbations: [approbation("t")] }), 2000);
    expect(releve.attente).toContain("qui ne l’a pas encore approuvée");
  });

  it("n’attend plus rien une fois validée ou annulée", () => {
    const validee = parcoursApprobation(
      depense({
        valideeLe: LE,
        approbationsRequises: 2,
        approbations: [approbation("t"), approbation("x")],
      }),
      1000,
    );
    expect(validee.attente).toBeNull();
    expect(validee.seconde).toContain("elle a été donnée");
    expect(validee.etapes[1].texte).toContain("Seconde approbation par Compte x");
    const annulee = depense({ annulation: { par: compte("a"), le: LE, motif: "Doublon" } });
    expect(parcoursApprobation(annulee, 1000).attente).toBeNull();
  });
});

describe("modification", () => {
  it("avertit seulement s’il reste une approbation en cours", () => {
    expect(avertissementModification(depense())).toBeNull();
    expect(
      avertissementModification(depense({ approbations: [approbation("x", true)] })),
    ).toBeNull();
    expect(avertissementModification(depense({ approbations: [approbation("t")] }))).toContain(
      "l’annule",
    );
  });

  it("repère un montant ou un justificatif changé depuis l’affichage", () => {
    const lue = empreinteDepense(depense(), [{ id: "p1" }]);
    expect(empreinteDepense(depense(), [{ id: "p1" }])).toBe(lue);
    expect(empreinteDepense(depense({ montantFcfa: 1600 }), [{ id: "p1" }])).not.toBe(lue);
    expect(empreinteDepense(depense(), [])).not.toBe(lue);
  });
});

describe("libellé de la seconde approbation", () => {
  const rendre = (court: boolean) =>
    renderToStaticMarkup(createElement(MarqueDepense, { etat: "seconde", court }));
  const page = (chemin: string) =>
    readFileSync(`src/app/admin/(espace)/finances/${chemin}/page.tsx`, "utf8");

  it("est court dans la liste, complet ailleurs", () => {
    expect(rendre(true)).toContain("Seconde approbation attendue");
    expect(rendre(false)).toContain("En attente de la seconde approbation (administrateur)");
    expect(page("depenses")).toContain("<MarqueDepense etat={etat} court />");
    expect(page("depenses")).toContain("statutSouple");
    expect(page("depenses/[id]")).toContain("<MarqueDepense etat={etat} />");
    expect(page("rapports/commissions")).not.toMatch(/MarqueDepense[^>]*court/);
  });
});
