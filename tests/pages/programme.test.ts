import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import ProgrammePage, { metadata } from "@/app/(site)/programme/page";
import { rubans } from "@/components/pages/programme/ruban";
import { causes, commissionScientifique } from "@/content/causes";
import { programme } from "@/content/programme";

const html = renderToStaticMarkup(createElement(ProgrammePage));
// Texte visible, espaces insécables et entités ramenés à l’écriture des contenus.
const normaliser = (texte: string) => texte.replace(/[\s\u00A0\u202F]+/g, " ").trim();
const texte = normaliser(html.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#x27;/g, "'"));
describe("page Programme", () => {
  it("a un seul h1", () => {
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
  });

  it("donne à chaque jour son ancre, dans l’ordre, et un lien qui y mène", () => {
    const positions = programme.map(({ code }) => html.indexOf(`id="${code}"`));
    expect(positions.every((position) => position > 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    for (const { code } of programme) {
      expect(html.split(`id="${code}"`)).toHaveLength(2);
      expect(html).toContain(`href="#${code}"`);
    }
  });

  it("affiche chaque étape des cinq jours", () => {
    for (const { journee, soiree } of programme) {
      for (const etape of [...journee.etapes, ...(soiree?.etapes ?? [])]) {
        for (const champ of [etape.titre, etape.detail, etape.lieu, etape.moment]) {
          if (champ) expect(texte).toContain(normaliser(champ));
        }
      }
    }
  });

  it("garde les faits du programme officiel", () => {
    const faits = [
      "Grande Caravane Rotary",
      "En ville : fanfare, camion podium, sensibilisation",
      "maladies rénales",
      "Troupes culturelles",
      "sac, t-shirt, livret",
      "Visite aux autorités",
      "Environ 2 h dans une parcelle de cacao : 250 arbres d’ombrage plantés",
      "Accueil des délégations, prestations du terroir",
      "renforcement des capacités des clubs",
      "Déjeuner des formations",
      "salles Chêne, Sycomore, Cyprès, Espérance et Palmier",
      "artiste invité",
      "Distinctions et trophées",
      "Hôtel La Grâce, salle Panoramique",
      "Immigration clandestine, néphrotoxicité et pesticides, cause animale",
      "Salle de plénière de 400 places",
      "Repas champêtre, festival de grillades, expositions-ventes",
      "Bogats Beach",
      "Départ des délégations",
    ];
    expect(faits.filter((fait) => !texte.includes(fait))).toEqual([]);
  });

  it("signale les horaires et le lieu de la plénière encore ouverts", () => {
    expect(texte).toContain("Horaires : à venir");
    expect(texte).toContain("Lieu à confirmer : mairie ou Université Jean Lorougnon Guédé");
  });

  it("présente les activités et leurs causes sans tableau", () => {
    expect(html).not.toContain("<table");
    for (const { activite, volet, causesRI } of causes) {
      for (const valeur of [activite, volet, ...causesRI]) expect(texte).toContain(valeur);
    }
    for (const travail of commissionScientifique) expect(texte).toContain(travail);
  });

  it("mène aux deux inscriptions en fin de page", () => {
    const fin = html.slice(html.indexOf('id="titre-inscription"'));
    expect(fin).toContain('href="/inscription"');
    expect(fin).toContain('href="/inscription/club"');
  });

  it("n’affiche ni quantième ni heure", () => {
    expect(texte).not.toMatch(/\d\s*(?:er)?\s*février/i);
    expect(texte).not.toMatch(/(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche) \d/i);
    expect(texte).not.toMatch(/\b\d{1,2}\s?h\s?\d{2}\b/);
  });

  it("a son titre et son adresse canonique", () => {
    expect(metadata.title).toBe("Programme · Daloa 2028");
    expect(metadata.alternates?.canonical).toBe("/programme");
  });
});

describe("ruban de la semaine", () => {
  const fin = (trace: string, depart: [number, number]) => {
    let [x, y] = depart;
    for (const [, commande, suite] of trace.matchAll(/([MHAC])([^MHAC]*)/g)) {
      const n = (suite.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
      if (commande === "H") x = n[0];
      else [x, y] = n.slice(-2);
    }
    return [x, y] as [number, number];
  };

  it.each(Object.entries(rubans))("%s : chaque jour part du bout du précédent", (_, { traces }) => {
    let bout: [number, number] | null = null;
    for (const { code } of programme) {
      const trace = traces[code];
      const depart = trace.match(/^M(-?\d+) (\d+)/)!.slice(1).map(Number) as [number, number];
      if (bout) expect(depart).toEqual(bout);
      bout = fin(trace, depart);
    }
  });
});
