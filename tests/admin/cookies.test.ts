// Déconnexion : tout ce que les écrans ont gardé est effacé, avec le chemin de la pose.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { COOKIES_A_OUBLIER } from "@/components/admin/cookiesAOublier";
import {
  effacerRechercheBibliotheque,
  rechercherBibliotheque,
} from "@/components/admin/documents/bibliotheque/actions";
import { rechercherAnnuaire } from "@/components/admin/profils/annuaire/actions";
import { memoriserFiltres } from "@/components/admin/projet/activites/memoriser";
import {
  rechercherClubs,
  rechercherDossiers,
} from "@/components/admin/recherche/actions";
import { rechercherEntreprises } from "@/components/admin/sponsors/entreprises/memoriser";
import { seDeconnecter } from "@/components/admin/soumissionsSession";

interface Options {
  httpOnly?: boolean;
  sameSite?: string;
  secure?: boolean;
  path?: string;
  maxAge?: number;
}

// Comme un navigateur, un cookie se désigne par son nom ET son chemin.
const bocal = vi.hoisted(() => new Map<string, string>());
const poses = vi.hoisted(() => [] as { nom: string; options: Options }[]);

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => undefined,
    set: (nom: string, valeur: string, options: Options) => {
      poses.push({ nom, options });
      const cle = `${nom} ${options.path}`;
      if (options.maxAge === 0) bocal.delete(cle);
      else bocal.set(cle, valeur);
    },
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (adresse: string) => {
    throw new Error(`REDIRECTION ${adresse}`);
  },
}));
vi.mock("@/components/admin/garde", () => ({
  exigerCompte: async () => ({ acteur: "compte-a" }),
}));
vi.mock("@/server/actions/session", () => ({ deconnecterComite: vi.fn() }));
vi.mock("@/server/documents/actions/dossiers", () => ({}));
vi.mock("@/components/admin/conclure", () => ({}));

/** Cookies qui survivent volontairement à la déconnexion, avec la raison. */
const CONSERVES: Record<string, string> = {
  comite_rappel_mdp:
    "préférence volontaire de l’appareil, empreintes sans donnée personnelle",
  comite_temoin: "témoin d’annonce : jeton aléatoire, 30 s",
};

const RACINE = fileURLToPath(new URL("../..", import.meta.url));

function nomsEcrits(dossier: string): { nom: string; fichier: string }[] {
  return readdirSync(join(RACINE, dossier), {
    recursive: true,
    encoding: "utf8",
  })
    .filter((chemin) => /\.tsx?$/.test(chemin))
    .flatMap((chemin) => {
      const texte = readFileSync(join(RACINE, dossier, chemin), "utf8");
      return [...texte.matchAll(/comite_\w*/g)].map(([nom]) => ({
        nom,
        fichier: join(dossier, chemin),
      }));
    });
}

const chercher = async (action: (formulaire: FormData) => Promise<void>) => {
  const formulaire = new FormData();
  formulaire.set("recherche", "Nom Fictif");
  await expect(action(formulaire)).rejects.toThrow(/^REDIRECTION /);
};

beforeEach(() => {
  bocal.clear();
  poses.length = 0;
});

describe("déconnexion", () => {
  it("efface ce que les écrans ont posé, sur le même chemin", async () => {
    await chercher(rechercherDossiers);
    await chercher(rechercherClubs);
    await chercher(rechercherBibliotheque);
    await chercher(rechercherEntreprises);
    await memoriserFiltres("compte-a", { statut: "EN_COURS" });
    const annuaire = new FormData();
    annuaire.set("nom", "Nom Fictif");
    await expect(rechercherAnnuaire(annuaire)).rejects.toThrow(/^REDIRECTION /);
    expect(bocal.size).toBe(COOKIES_A_OUBLIER.length);

    await expect(seDeconnecter()).rejects.toThrow(/^REDIRECTION /);
    expect([...bocal.keys()]).toEqual([]);
  });

  it("efface chaque cookie déclaré, avec les attributs de la pose, et aucun conservé", async () => {
    await chercher(effacerRechercheBibliotheque);
    const [reference] = poses.splice(0);

    await expect(seDeconnecter()).rejects.toThrow(/^REDIRECTION /);
    expect(poses.map(({ nom }) => nom).sort()).toEqual(
      [...COOKIES_A_OUBLIER].sort(),
    );
    for (const { options } of poses) expect(options).toEqual(reference.options);
    expect(poses.filter(({ nom }) => nom in CONSERVES)).toEqual([]);
  });
});

describe("garde-fou", () => {
  it("connaît tout nom de cookie écrit dans les écrans du comité", () => {
    const trouves = [
      ...nomsEcrits("src/components/admin"),
      ...nomsEcrits("src/app/admin"),
    ];
    expect(trouves.length).toBeGreaterThan(0);
    // Un échec ici : déclarer le cookie (`cookiesAOublier.ts`) ou l’ajouter à `CONSERVES`.
    const inconnus = trouves.filter(
      ({ nom }) =>
        !COOKIES_A_OUBLIER.includes(nom) && !Object.hasOwn(CONSERVES, nom),
    );
    expect(inconnus).toEqual([]);
  });
});
