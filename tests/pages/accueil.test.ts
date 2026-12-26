// Sections de l’accueil branchées sur une lecture : partenaires et paiement. Tout est fictif.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import AccueilPage, { dynamic, metadata } from "@/app/(site)/page";
import { Formules } from "@/components/site/accueil/Formules";
import { Partenaires } from "@/components/site/accueil/Partenaires";
import { MOYENS_PAIEMENT } from "@/content/formules";
import type { CoordonneeReglement } from "@/content/reglement";
import {
  lireSponsorsPublics,
  type GroupeSponsors,
  type SponsorPublic,
} from "@/server/sponsors/public";

vi.mock("@/server/sponsors/public", () => ({ lireSponsorsPublics: vi.fn(async () => []) }));
vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));

const sponsor: SponsorPublic = {
  nom: "Société Fictive",
  logo: { src: "/api/sponsors/logo/fictif?taille=grande", srcSet: "x 240w", largeur: 240, hauteur: 240 },
  siteWeb: "https://fictive.example.test/",
  format: null,
};

const autre = (nom: string, n: number): SponsorPublic => ({
  ...sponsor,
  nom,
  logo: { ...sponsor.logo, src: `/api/sponsors/logo/fictif${n}?taille=grande` },
  siteWeb: null,
});

const texte = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\u00A0/g, " ");

const COORDONNEES: CoordonneeReglement[] = [
  { moyen: "WAVE", intitule: "Compte fictif", identifiant: "00 00", beneficiaire: "Fictif" },
];

describe("aperçu de partage de l’accueil", () => {
  it("donne l’adresse de la page, le titre, la description et l’image", () => {
    expect(metadata.alternates?.canonical).toBe("/");
    expect(metadata.openGraph).toMatchObject({
      url: "/",
      title: "45e Intervilles Rotary · Daloa 2028",
      images: [{ url: "/partage/intervilles-daloa-2028.jpg", width: 1200, height: 630 }],
    });
    expect(metadata.openGraph?.description).toContain("Daloa");
  });
});

describe("partenaires de l’accueil", () => {
  it("sans sponsor, garde les arguments", () => {
    const html = renderToStaticMarkup(createElement(Partenaires, { groupes: [] }));
    expect(html).toContain("Devenir partenaire");
    expect(html).toContain("Audience");
    expect(html).not.toContain("<img");
  });

  const groupes: GroupeSponsors<SponsorPublic>[] = [
    {
      format: { code: "TABLE_HONNEUR", libelle: "Table d’honneur au Dîner Gala" },
      sponsors: [sponsor, autre("Deuxième Société Fictive", 2)],
    },
    { format: null, sponsors: [autre("Troisième Société Fictive", 3)] },
  ];
  const rendre = (liste = groupes) =>
    renderToStaticMarkup(createElement(Partenaires, { groupes: liste }));
  const titres = (html: string) =>
    [...html.matchAll(/<h([1-6])[^>]*>(.*?)<\/h\1>/g)].map(
      ([, niveau, contenu]) => `${niveau} ${texte(contenu).trim()}`,
    );

  it("groupe les logos par format, dans l’ordre de la lecture", () => {
    const html = rendre();
    expect(titres(html)).toEqual([
      "2 Nos partenaires",
      "3 Table d’honneur au Dîner Gala",
      "3 Autres soutiens",
    ]);
    const places = [
      'alt="Société Fictive"',
      'alt="Deuxième Société Fictive"',
      "Autres soutiens",
      'alt="Troisième Société Fictive"',
    ].map((extrait) => html.indexOf(extrait));
    expect(places[0]).toBeGreaterThan(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
  });

  it("écrit chaque nom sous son logo, visible", () => {
    const html = rendre();
    for (const { sponsors } of groupes) {
      for (const { nom } of sponsors) {
        // Sous la plaque : dans un lien ou un texte que rien ne réserve aux lecteurs d’écran.
        expect(html).toMatch(new RegExp(`</span>(<a [^>]*><span>|<span class="[^"]*">)${nom}</span>`));
        expect(html).toContain(`alt="${nom}"`);
      }
    }
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).not.toContain("/_next/image");
  });

  it("mène à tous les partenaires et à la demande, sans argumentaire", () => {
    const html = rendre();
    expect(html).toContain('href="/partenaires"');
    expect(texte(html)).toContain("Voir tous les partenaires");
    expect(html).toContain('href="/partenaires#demande"');
    expect(html).not.toContain("Audience");
  });

  /** `nombres` sponsors par groupe, numérotés dans l’ordre du contrat. */
  const enGroupes = (nombres: number[]): GroupeSponsors<SponsorPublic>[] => {
    let rang = 0;
    const codes = ["PARTENARIAT_EVENEMENT", "TABLE_HONNEUR", "STAND_VILLAGE"] as const;
    return nombres.map((nombre, i) => ({
      format: { code: codes[i], libelle: `Format fictif ${i + 1}` },
      sponsors: Array.from({ length: nombre }, () => autre(`Sponsor n° ${++rang}.`, rang)),
    }));
  };
  const noms = (html: string) => [...html.matchAll(/alt="([^"]+)"/g)].map(([, nom]) => nom);

  it.each([
    [[5, 7], 12, "Voir tous les partenaires"],
    [[5, 8], 12, "Voir tous les partenaires (13)"],
    [[5, 7, 8], 12, "Voir tous les partenaires (20)"],
  ])("plafonne les groupes %j à douze logos, dans l’ordre", (nombres, montres, lien) => {
    const html = rendre(enGroupes(nombres));
    expect(noms(html)).toEqual(Array.from({ length: montres }, (_, i) => `Sponsor n° ${i + 1}.`));
    expect(html.match(/<a [^>]*href="\/partenaires"[^>]*>(.*?)<\/a>/)).not.toBeNull();
    expect(texte(html)).toContain(lien);
    if (!lien.includes("(")) expect(texte(html)).not.toContain(`${lien} (`);
    // Un groupe entièrement au-delà du plafond ne laisse pas d’étiquette orpheline.
    expect(titres(html)).not.toContain("3 Format fictif 3");
  });

  it("met chaque étiquette en tête de son groupe et nomme la liste avec elle", () => {
    const html = rendre(enGroupes([2, 1]));
    const listes = [...html.matchAll(/<ul [^>]*aria-labelledby="([^"]+)"[^>]*>(.*?)<\/ul>/g)];
    expect(listes).toHaveLength(2);
    for (const [, id, contenu] of listes) {
      expect(contenu).toMatch(new RegExp(`^<li [^>]*><h3 id="${id}"`));
      expect(contenu.match(/<h3/g)).toHaveLength(1);
    }
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("garde l’intitulé quand le plafond ne laisse voir qu’un des formats", () => {
    expect(titres(rendre(enGroupes([12, 1])))).toEqual(["2 Nos partenaires", "3 Format fictif 1"]);
  });

  it("sans format enregistré, n’ajoute pas d’intitulé", () => {
    expect(titres(rendre([{ format: null, sponsors: [sponsor] }]))).toEqual(["2 Nos partenaires"]);
  });
});

describe("paiement de l’accueil", () => {
  const rendre = (mode: "en-ligne" | "declare", coordonnees: CoordonneeReglement[] = []) =>
    texte(renderToStaticMarkup(createElement(Formules, { mode, coordonnees })));

  it("n’annonce le paiement en ligne que s’il est ouvert", () => {
    expect(rendre("en-ligne")).toContain(`${MOYENS_PAIEMENT}.`);
    for (const coordonnees of [[], COORDONNEES]) {
      const declare = rendre("declare", coordonnees);
      expect(declare).not.toMatch(/en ligne|carte bancaire|plateforme/i);
      expect(declare).toContain("versement");
    }
    expect(rendre("declare")).toContain("Le comité vous communiquera les coordonnées de règlement.");
    expect(rendre("declare", COORDONNEES)).toContain("vous réglez aux coordonnées indiquées");
  });
});

describe("page d’accueil", () => {
  it("est rendue à la demande et lit les sponsors publics", async () => {
    vi.stubEnv("PAYMENT_PROVIDER", "declare");
    vi.mocked(lireSponsorsPublics).mockResolvedValueOnce([{ format: null, sponsors: [sponsor] }]);
    const html = renderToStaticMarkup(await AccueilPage());
    vi.unstubAllEnvs();
    expect(dynamic).toBe("force-dynamic");
    expect(html).toContain('alt="Société Fictive"');
    expect(texte(html)).toContain("coordonnées de règlement");
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
