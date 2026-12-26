import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import {
  ENTREES,
  GROUPES,
  MON_COMPTE,
  navigationPour,
  type EntreeMenu,
} from "@/components/admin/navigation";
import { etatCourant } from "@/components/admin/navigation.courant";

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
    const reservee: EntreeMenu = {
      href: "/admin/a",
      libelle: "A",
      groupe: "comite",
      role: "ADMINISTRATEUR",
    };
    expect(titres("MEMBRE", [reservee])).not.toContain("Comité");
    expect(titres("MEMBRE")).toContain("Finances");
  });

  it("montre au membre les trois écrans du comité, chacun dans son groupe", () => {
    const { groupes } = navigationPour("MEMBRE");
    const liens = (titre: string) => adresses(groupes.find((g) => g.titre === titre)!.liens);
    expect(liens("Organisation")).toContain("/admin/documents");
    expect(liens("Finances")).toEqual([
      "/admin/finances",
      "/admin/finances/depenses",
      "/admin/finances/recettes",
      "/admin/finances/tresorerie",
      "/admin/finances/rapports",
      "/admin/sponsors",
    ]);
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

// Routes lues dans le dossier : une page ajoutée est vérifiée d’office. `[x]` : faux identifiant.
const ROUTES = readdirSync(
  fileURLToPath(new URL("../../src/app/admin/(espace)", import.meta.url)),
  { recursive: true, encoding: "utf8" },
)
  .map((fichier) => fichier.replaceAll("\\", "/"))
  .filter((fichier) => /(^|\/)page\.tsx$/.test(fichier))
  .map((fichier) => `/admin/${fichier}`.replace(/\/page\.tsx$/, "").replace(/\[[^\]]+\]/g, "x1"));

describe.each(["MEMBRE", "ADMINISTRATEUR"] as const)("surlignage, %s", (role) => {
  const { principaux, secondaires } = navigationPour(role);
  const liens = [...principaux, ...secondaires, { href: MON_COMPTE, couvertes: undefined }];
  const courantes = (chemin: string) =>
    liens.flatMap(({ href, couvertes }) => {
      const etat = etatCourant(href, chemin, couvertes);
      return etat ? [{ href, etat }] : [];
    });

  it("découvre les routes", () => {
    expect(ROUTES).toContain("/admin");
    expect(ROUTES).toContain("/admin/finances/depenses/x1/modifier");
  });

  it.each(ROUTES)("marque une seule entrée sur %s", (route) => {
    // Seule justification : la page réservée, dont le membre n’a pas l’entrée.
    const reservee = route === "/admin/comptes" || route === "/admin/partenariats";
    const attendu = role === "MEMBRE" && reservee ? 0 : 1;
    const marquees = courantes(route);
    expect(marquees).toHaveLength(attendu);
    for (const { href, etat } of marquees) expect(etat).toBe(href === route ? "page" : "true");
  });

  it("choisit l’entrée la plus précise", () => {
    const cas = {
      "/admin/projet": "/admin/projet",
      "/admin/projet/activites/calendrier": "/admin/projet/activites",
      "/admin/projet/jalons": "/admin/projet/jalons",
      "/admin/finances/reglages": "/admin/finances",
      "/admin/finances/depenses/x1": "/admin/finances/depenses",
    };
    for (const [route, href] of Object.entries(cas)) {
      expect(courantes(route).map((c) => c.href), route).toEqual([href]);
    }
  });
});

describe("liens envoyés au navigateur", () => {
  it("ne nomme pas une sous-entrée interdite dans les entrées couvertes", () => {
    const entrees: EntreeMenu[] = [
      { href: "/admin/a", libelle: "A" },
      { href: "/admin/a/b", libelle: "B", role: "ADMINISTRATEUR" },
    ];
    expect(JSON.stringify(navigationPour("MEMBRE", entrees))).not.toContain("/admin/a/b");
    expect(navigationPour("ADMINISTRATEUR", entrees).secondaires[0].couvertes).toEqual([
      "/admin/a/b",
    ]);
  });
});

describe("demandes de partenariat", () => {
  const liens = (role: "MEMBRE" | "ADMINISTRATEUR", sponsoring: boolean) =>
    adresses(
      navigationPour(role, ENTREES, { sponsoring }).groupes.flatMap((groupe) => groupe.liens),
    );

  it("réserve « Partenariats » aux administrateurs et aux habilités « sponsoring »", () => {
    expect(liens("MEMBRE", false)).not.toContain("/admin/partenariats");
    expect(liens("MEMBRE", true)).toContain("/admin/partenariats");
    expect(liens("ADMINISTRATEUR", false)).toContain("/admin/partenariats");
  });

  it("reste masqué quand la mise en page n’a rien posé", () => {
    expect(JSON.stringify(navigationPour("MEMBRE"))).not.toContain("/admin/partenariats");
  });
});
