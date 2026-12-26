// Page « Partenaires » avec des sponsors. Tout est fictif.
// Le socle des sponsors passe EN PREMIER : il désigne la base et le stockage de test.
import {
  contactSponsor,
  engagement,
  entreprise,
  habiliteSponsoring,
  logoSponsor,
  viderSponsors,
} from "../server/sponsors/helpers";

import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import PartenairesPage, { dynamic } from "@/app/(site)/partenaires/page";
import { PagePartenaires } from "@/components/pages/partenaires/PagePartenaires";
import { db } from "@/server/db";
import type { GroupeSponsors, SponsorPublic } from "@/server/sponsors/public";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const sponsor = (n: number, siteWeb: string | null = null): SponsorPublic => ({
  nom: `Société Fictive n° ${n}`,
  logo: {
    src: `/api/sponsors/logo/fictif${n}?taille=grande`,
    srcSet: `/api/sponsors/logo/fictif${n}?taille=petite 240w, /api/sponsors/logo/fictif${n}?taille=grande 960w`,
    largeur: 960,
    hauteur: 240,
  },
  siteWeb,
  format: null,
});

const groupes: GroupeSponsors<SponsorPublic>[] = [
  {
    format: { code: "TABLE_HONNEUR", libelle: "Table d’honneur au Dîner Gala" },
    sponsors: [sponsor(1, "https://un.example.test/"), sponsor(2)],
  },
  { format: null, sponsors: [sponsor(3)] },
];

const rendre = (liste?: GroupeSponsors<SponsorPublic>[]) =>
  renderToStaticMarkup(createElement(PagePartenaires, { groupes: liste }));

const CODES = [
  "PARTENARIAT_EVENEMENT",
  "TABLE_HONNEUR",
  "STAND_VILLAGE",
  "SOUTIEN_ACTION_INTERET_PUBLIC",
] as const;

describe("disposition des logos", () => {
  const listes = (nombres: number[]) => {
    let rang = 0;
    const html = rendre(
      nombres.map((nombre, i) => ({
        format: { code: CODES[i], libelle: `Format fictif ${i}` },
        sponsors: Array.from({ length: nombre }, () => sponsor(++rang)),
      })),
    );
    return [...html.matchAll(/<ul role="list" class="[^"]*" style="--telephone[^"]*"/g)].map(
      ([liste]) => liste.replace(/ class="[^"]*"/, ""),
    );
  };

  it.each([
    [[1, 2], "--telephone:1;--tablette:2;--ordinateur:3"],
    [[1, 5], "--telephone:2;--tablette:3;--ordinateur:4"],
    [[1, 4, 7, 13], "--telephone:2;--tablette:4;--ordinateur:5"],
  ])("donne à tous les groupes %j les mêmes colonnes", (nombres, colonnes) => {
    expect(listes(nombres)).toEqual(nombres.map(() => `<ul role="list" style="${colonnes}"`));
  });

  it("ne donne à aucune vignette un format à part", () => {
    const css = readFileSync("src/components/pages/partenaires/Logos.module.css", "utf8");
    expect(css).not.toMatch(/:(first|last|nth)-|seule[A-Z]/);
  });
});

describe("plaque des logos", () => {
  // Une plaque par logo : son attribut class n’a une classe de plus que si le logo est très clair.
  const classesPlaques = (html: string) =>
    [...html.matchAll(/<span class="([^"]*)"><img /g)].map(([, classes]) => classes.split(" "));

  it("garde la plaque blanche sans champ ou avec false", () => {
    const sansChamp = classesPlaques(rendre([{ format: null, sponsors: [sponsor(1)] }]));
    const faux = classesPlaques(
      rendre([{ format: null, sponsors: [{ ...sponsor(2), logoTresClair: false }] }]),
    );
    expect(sansChamp).toHaveLength(1);
    expect(sansChamp[0]).toHaveLength(1);
    expect(faux[0]).toHaveLength(1);
  });

  it("pose un logo très clair sur la plaque sombre, en plus de la plaque", () => {
    const vraiment = classesPlaques(
      rendre([{ format: null, sponsors: [{ ...sponsor(3), logoTresClair: true }] }]),
    );
    expect(vraiment[0]).toHaveLength(2);
    expect(readFileSync("src/components/pages/partenaires/Logos.module.css", "utf8")).toMatch(
      /\.plaqueSombre \{\s*background: var\(--encre\);/,
    );
  });
});

describe("page partenaires", () => {
  it("sans sponsor, garde sa présentation, sans section vide", () => {
    const html = rendre([]);
    expect(html).toBe(rendre(undefined));
    expect(html).not.toContain("Nos partenaires");
    expect(html).not.toContain("<img");
    expect(html).toContain('id="formats"');
  });

  it("montre les sponsors par format, puis les formats et la demande", () => {
    const html = rendre(groupes);
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html.indexOf("Nos partenaires")).toBeGreaterThan(-1);
    expect(html.indexOf("Nos partenaires")).toBeLessThan(html.indexOf('id="formats"'));
    expect(html).toContain('id="demande"');
    expect(html).toContain("Autres soutiens");
    expect(html.match(/<img/g)).toHaveLength(3);
    expect(html).not.toContain("/_next/image");
    const image = /<img[^>]*fictif1\?[^>]*>/.exec(html)![0];
    for (const attribut of ["srcSet=", "sizes=", 'width="960"', 'height="240"', 'loading="lazy"']) {
      expect(image).toContain(attribut);
    }
    expect(image).toContain('alt="Société Fictive n° 1"');
  });

  it("ne lie que les sponsors qui ont un site, avec un nom accessible", () => {
    const liens = rendre(groupes).match(/<a[^>]*example\.test[^>]*>.*?<\/a>/g)!;
    expect(liens).toHaveLength(1);
    expect(liens[0]).toContain('rel="noopener noreferrer"');
    expect(liens[0].replace(/<[^>]+>/g, "")).toBe("Société Fictive n° 1\u00A0: voir son site");
  });
});

describe("lecture de la page", () => {
  beforeEach(viderSponsors);

  const rendrePage = async () =>
    renderToStaticMarkup(await PartenairesPage({ searchParams: Promise.resolve({}) }));

  it("est rendue à la demande, ne laisse rien fuir et suit un retrait", async () => {
    const { id: creeParId } = await habiliteSponsoring();
    const { id } = await entreprise({
      creeParId,
      etape: "CONFIRME",
      raisonSociale: "Société Fictive INTERNE",
      nomPublic: "Société Fictive",
      notes: "INTERNE notes",
    });
    await logoSponsor({ entrepriseId: id });
    await engagement({ entrepriseId: id, montantPromisFcfa: 7654321 });
    await contactSponsor({
      entrepriseId: id,
      nom: "INTERNE",
      email: "interne@example.test",
      telephone: "+2250700000099",
    });

    expect(dynamic).toBe("force-dynamic");
    const html = await rendrePage();
    expect(html).toContain('alt="Société Fictive"');
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(([, trouve]) => trouve);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
    for (const secret of ["INTERNE", "7654321", "interne@", "0700000099", id, creeParId]) {
      expect(html).not.toContain(secret);
    }

    await db.entreprise.update({ where: { id }, data: { masqueeDuSite: true } });
    expect(await rendrePage()).not.toContain("Société Fictive");
  });
});
