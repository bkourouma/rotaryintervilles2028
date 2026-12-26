import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import {
  ENTREES,
  GROUPES,
  MON_COMPTE,
  navigationPour,
  type EntreeMenu,
} from "@/components/admin/navigation";

const titres = (role: "MEMBRE" | "ADMINISTRATEUR", entrees?: readonly EntreeMenu[]) =>
  navigationPour(role, entrees).groupes.map(({ titre }) => titre);
const adresses = (liens: { href: string }[]) => liens.map(({ href }) => href);

const fichierDePage = (href: string) =>
  fileURLToPath(
    new URL(
      `../../src/app/admin/(espace)${href.replace(/^\/admin/, "")}/page.tsx`,
      import.meta.url,
    ),
  );

describe("configuration du menu", () => {
  it("ne contient ni adresse ni libellé en double", () => {
    for (const cle of ["href", "libelle"] as const) {
      expect(new Set(ENTREES.map((e) => e[cle])).size).toBe(ENTREES.length);
    }
  });

  it("ne mène qu’à des pages qui existent", () => {
    for (const href of [...adresses([...ENTREES]), MON_COMPTE]) {
      expect(existsSync(fichierDePage(href)), href).toBe(true);
    }
  });

  it("tient trois onglets dans la barre basse", () => {
    expect(navigationPour("MEMBRE").principaux).toHaveLength(3);
  });
});

describe("droits et groupes", () => {
  it("retire les entrées dont le compte n’a pas le droit, partout", () => {
    const membre = navigationPour("MEMBRE");
    const vues = [
      ...membre.principaux,
      ...membre.secondaires,
      ...membre.groupes.flatMap((g) => g.liens),
      ...membre.groupesPlus.flatMap((g) => g.liens),
    ];
    expect(adresses(vues)).not.toContain("/admin/comptes");
    expect(JSON.stringify(membre)).not.toContain("ADMINISTRATEUR");
  });

  it("écrit chaque entrée permise une seule fois", () => {
    const { principaux, secondaires, groupes, groupesPlus } = navigationPour("ADMINISTRATEUR");
    const toutes = adresses([...ENTREES]).sort();
    expect(adresses([...principaux, ...secondaires]).sort()).toEqual(toutes);
    expect(adresses(groupes.flatMap((g) => g.liens)).sort()).toEqual(toutes);
    expect(adresses(groupesPlus.flatMap((g) => g.liens))).toEqual(adresses(secondaires));
  });

  it("masque un groupe vide, y compris faute de droit", () => {
    expect(titres("ADMINISTRATEUR")).toContain("Comité");
    expect(titres("MEMBRE")).not.toContain("Comité");
    expect(titres("MEMBRE")).toContain("Finances");
  });

  it("montre au membre les trois écrans du comité, chacun dans son groupe", () => {
    const { groupes } = navigationPour("MEMBRE");
    const liens = (titre: string) => adresses(groupes.find((g) => g.titre === titre)!.liens);
    expect(liens("Organisation")).toContain("/admin/documents");
    expect(liens("Finances")).toEqual(["/admin/finances", "/admin/finances/depenses"]);
  });

  it("range les groupes dans l’ordre fixé, quel que soit celui des entrées", () => {
    const entrees = [...GROUPES]
      .reverse()
      .map(({ cle }) => ({ href: `/admin/${cle}`, libelle: cle, groupe: cle }));
    expect(titres("MEMBRE", entrees)).toEqual([
      "Inscriptions",
      "Organisation",
      "Finances",
      "Communication",
      "Comité",
    ]);
  });
});
