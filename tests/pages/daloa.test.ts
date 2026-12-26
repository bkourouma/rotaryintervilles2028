import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import DaloaPage, { metadata } from "@/app/(site)/daloa/page";
import { evenement, origineSurnom } from "@/content/evenement";
import { capaciteVille } from "@/content/hebergement";
import { circuitsDecouverte, localites, patrimoine } from "@/content/patrimoine";

const html = renderToStaticMarkup(createElement(DaloaPage));
const normaliser = (texte: string) => texte.replace(/[\s\u00A0\u202F]+/g, " ").trim();
const enTexte = (morceau: string) => normaliser(morceau.replace(/<[^>]+>/g, ""));
const texte = enTexte(html);

describe("localités du patrimoine", () => {
  it("chaque localité porte au moins un lieu, chaque lieu une localité connue", () => {
    const codes = localites.map(({ code }) => code);
    expect(new Set(codes).size).toBe(codes.length);
    expect([...new Set(patrimoine.map((site) => site.localite))].sort()).toEqual([...codes].sort());
  });

  it("la localité est celle que nomme le lieu", () => {
    for (const site of patrimoine) {
      const nom = localites.find(({ code }) => code === site.localite)!.nom;
      expect(`${site.nom} ${site.description}`).toContain(nom);
    }
  });
});

describe("page Daloa", () => {
  it("a un seul h1, qui nomme la ville", () => {
    const titres = html.match(/<h1[ >].*?<\/h1>/g) ?? [];
    expect(titres).toHaveLength(1);
    expect(enTexte(titres[0]!)).toBe("Daloa, la cité des antilopes");
  });

  it("affiche les huit lieux et leur description", () => {
    expect(patrimoine).toHaveLength(8);
    for (const { nom, description } of patrimoine) {
      expect(texte).toContain(normaliser(nom));
      expect(texte).toContain(normaliser(description));
    }
  });

  it("relie chaque capsule du plan à son île", () => {
    for (const { code } of localites) {
      expect(html).toContain(`href="#${code}"`);
      expect(html.split(`id="${code}"`)).toHaveLength(2);
    }
  });

  it("dit que le plan est sans échelle", () => {
    expect(texte).toContain("sans échelle");
    expect(texte).toContain("n’indique ni distance ni direction");
  });

  it("raconte le surnom, l’accueil et les circuits prévus", () => {
    for (const phrase of [origineSurnom, evenement.accueil, circuitsDecouverte]) {
      expect(texte).toContain(normaliser(phrase));
    }
  });

  it("dessine une maison par établissement", () => {
    const total = capaciteVille.categories.reduce((somme, { nombre }) => somme + nombre, 0);
    expect(html.match(/viewBox="0 0 40 44"/g)).toHaveLength(total);
  });

  it("a son titre et son adresse canonique", () => {
    expect(metadata.title).toBe("Découvrir Daloa · Daloa 2028");
    expect(metadata.alternates?.canonical).toBe("/daloa");
  });
});
