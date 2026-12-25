import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it, vi } from "vitest";

import robots from "@/app/robots";
import sitemap from "@/app/sitemap";

const RACINE = fileURLToPath(new URL("../../", import.meta.url));
const SRC_APP = join(RACINE, "src", "app");
const SITE_PAR_DEFAUT = "http://localhost:3000";

const CHEMINS_ATTENDUS = [
  "/",
  "/programme",
  "/daloa",
  "/hebergement",
  "/partenaires",
  "/comite",
  "/contact",
  "/mentions-legales",
  "/confidentialite",
  "/inscription",
  "/inscription/club",
];

const PREFIXES_INTERDITS = ["/admin", "/inscription/suivi", "/inscription/paiement"];

/** Liens vers le suivi et le paiement des inscriptions : hors de ce contrôle (autre lot). */
const PREFIXES_AUTRE_LOT = ["/inscription/suivi", "/inscription/paiement"];

function fichiersSous(dossier: string): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((entree) => {
    const chemin = join(dossier, entree.name);
    return entree.isDirectory() ? fichiersSous(chemin) : [chemin];
  });
}

/** Routes servies par les page.tsx de src/app ; les groupes de routes « (…) » ne comptent pas. */
function routesDesPages(): Set<string> {
  const routes = new Set<string>();
  for (const fichier of fichiersSous(SRC_APP)) {
    if (!fichier.endsWith(`${sep}page.tsx`)) continue;
    const dossier = relative(SRC_APP, fichier).split(sep).slice(0, -1);
    const segments = dossier.filter((segment) => !/^\(.*\)$/.test(segment));
    routes.add(segments.length === 0 ? "/" : `/${segments.join("/")}`);
  }
  return routes;
}

function fichiersSource(dossiers: string[]): string[] {
  return dossiers
    .flatMap((dossier) => fichiersSous(join(RACINE, dossier)))
    .filter((fichier) => /\.tsx?$/.test(fichier));
}

/** Liens internes littéraux : href="/…", href={"/…"} ou href: "/…". */
const REGEX_HREF = /\bhref(?:=\{?|:)\s*["'](\/[^"']*)["']/g;

function liensInternes(fichiers: string[]): Map<string, string> {
  const liens = new Map<string, string>();
  for (const fichier of fichiers) {
    const texte = readFileSync(fichier, "utf8");
    for (const [, brut] of texte.matchAll(REGEX_HREF)) {
      const chemin = brut.split(/[?#]/)[0] || "/";
      if (!liens.has(chemin)) liens.set(chemin, relative(RACINE, fichier));
    }
  }
  return liens;
}

function urlsDuPlan(): string[] {
  return sitemap().map((entree) => entree.url);
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("sitemap", () => {
  it("liste exactement les 11 pages publiques en URL absolues", () => {
    vi.stubEnv("SITE_URL", "");
    const urls = urlsDuPlan();
    expect(urls).toHaveLength(CHEMINS_ATTENDUS.length);
    expect(urls).toEqual(CHEMINS_ATTENDUS.map((chemin) => `${SITE_PAR_DEFAUT}${chemin}`));
  });

  it("n'expose aucun espace interdit", () => {
    vi.stubEnv("SITE_URL", "");
    for (const url of urlsDuPlan()) {
      for (const interdit of PREFIXES_INTERDITS) {
        expect(url).not.toContain(interdit);
      }
    }
  });

  it("respecte SITE_URL, avec ou sans barre finale", () => {
    vi.stubEnv("SITE_URL", "https://daloa2028.example/");
    const avecBarre = urlsDuPlan();
    expect(avecBarre).toContain("https://daloa2028.example/");
    expect(avecBarre).toContain("https://daloa2028.example/programme");
    expect(avecBarre.some((url) => url.includes("//", "https://".length))).toBe(false);

    vi.stubEnv("SITE_URL", "https://daloa2028.example");
    expect(urlsDuPlan()).toEqual(avecBarre);
  });

  it("chaque chemin du plan a un page.tsx sous src/app", () => {
    vi.stubEnv("SITE_URL", "");
    const routes = routesDesPages();
    for (const url of urlsDuPlan()) {
      const chemin = new URL(url).pathname;
      expect(routes.has(chemin), `aucun page.tsx pour ${chemin}`).toBe(true);
    }
  });
});

describe("robots", () => {
  it("interdit les quatre préfixes privés et déclare le plan du site", () => {
    vi.stubEnv("SITE_URL", "");
    const regles = robots();
    const liste = Array.isArray(regles.rules) ? regles.rules : [regles.rules];
    const regleTous = liste.find((regle) => regle.userAgent === "*");
    expect(regleTous).toBeDefined();
    const interdits = [regleTous?.disallow ?? []].flat();
    for (const prefixe of [...PREFIXES_INTERDITS, "/api"]) {
      expect(interdits).toContain(prefixe);
    }
    expect(regleTous?.allow).toBe("/");
    expect(regles.sitemap).toBe(`${SITE_PAR_DEFAUT}/sitemap.xml`);
  });

  it("déclare le plan du site sous SITE_URL", () => {
    vi.stubEnv("SITE_URL", "https://daloa2028.example/");
    expect(robots().sitemap).toBe("https://daloa2028.example/sitemap.xml");
  });
});

describe("liens internes", () => {
  it("chaque lien littéral pointe vers une page.tsx ou un fichier de public/", () => {
    const routes = routesDesPages();
    const fichiers = fichiersSource(["src/components", "src/content", "src/app/(site)"]);
    expect(fichiers.length).toBeGreaterThan(0);

    const liens = liensInternes(fichiers);
    expect(liens.size, "moins de 8 liens internes trouvés").toBeGreaterThanOrEqual(8);

    const casses: string[] = [];
    for (const [chemin, origine] of liens) {
      // Routes d’un autre lot, contrôlées ailleurs.
      if (PREFIXES_AUTRE_LOT.some((prefixe) => chemin.startsWith(prefixe))) continue;
      const existePage = routes.has(chemin);
      const existeFichier = chemin !== "/" && existsSync(join(RACINE, "public", chemin));
      if (!existePage && !existeFichier) casses.push(`${chemin} (dans ${origine})`);
    }
    expect(casses).toEqual([]);
  });
});
