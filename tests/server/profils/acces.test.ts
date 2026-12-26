// Contrôle d'accès de TOUTES les actions et routes des profils présentes sur le disque :
// sans session, puis avec un compte désactivé. Une route publique se déclare ici.
import { envoi, image, profilEnBase, viderProfils } from "./helpers";
import { administrateur, seConnecter } from "../projet/helpers";

import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, expect, it, vi } from "vitest";

import { db } from "@/server/db";

vi.mock("next/headers", async () => (await import("../projet/helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

/** Publique à dessein : photos de la page « Comité », profils publics seulement. */
const ROUTES_PUBLIQUES = ["/api/profils/photo/[id]"];

const RACINE = fileURLToPath(new URL("../../../", import.meta.url));
const fichiers = (dossier: string) =>
  readdirSync(join(RACINE, dossier), { recursive: true, encoding: "utf8" })
    .filter((nom) => nom.endsWith(".ts"))
    .map((nom) => join(RACINE, dossier, nom));
const chemin = (fichier: string) => relative(RACINE, fichier).split(sep).join("/");

type Fonction = (...args: unknown[]) => Promise<unknown>;
const actions: [string, Fonction][] = [];
for (const fichier of fichiers("src/server/profils/actions")) {
  expect(readFileSync(fichier, "utf8").startsWith('"use server";')).toBe(true);
  const module_ = await import(/* @vite-ignore */ `@/${chemin(fichier).slice(4)}`);
  for (const [nom, valeur] of Object.entries(module_)) actions.push([nom, valeur as Fonction]);
}

const routes: { url: string; methode: string; traiter: Fonction }[] = [];
for (const fichier of fichiers("src/app/api/profils")) {
  const module_ = await import(/* @vite-ignore */ `@/${chemin(fichier).slice(4)}`);
  const url = chemin(fichier).slice("src/app".length, -"/route.ts".length);
  for (const [methode, traiter] of Object.entries(module_)) {
    routes.push({ url, methode, traiter: traiter as Fonction });
  }
}
const privees = routes.filter(({ url }) => !ROUTES_PUBLIQUES.includes(url));

let cible: string;
let photoId: string;
let eteint: string;

beforeAll(async () => {
  await viderProfils();
  cible = (await administrateur()).id;
  photoId = (await profilEnBase(cible)).photoId!;
  eteint = (await administrateur()).id;
});

const etat = async () => JSON.stringify(await db.profilComite.findMany());

async function session(cas: string) {
  const { seDeconnecter } = await import("../projet/helpers");
  seDeconnecter();
  if (cas === "compte désactivé") {
    await db.compteComite.update({ where: { id: eteint }, data: { actif: true } });
    await seConnecter({ id: eteint });
    await db.compteComite.update({ where: { id: eteint }, data: { actif: false } });
  }
}

it("trouve les actions et les routes", () => {
  expect(actions.length).toBeGreaterThanOrEqual(11);
  expect(routes.map((r) => `${r.methode} ${r.url}`).sort()).toEqual([
    "GET /api/profils/annuaire/photo/[id]",
    "GET /api/profils/photo/[id]",
    "POST /api/profils/photo",
  ]);
});

it.each(["sans session", "compte désactivé"])("refuse tout : %s", async (cas) => {
  await session(cas);
  const avant = await etat();
  for (const [nom, action] of actions) {
    // Une entrée valable, pour que le refus ne vienne pas de la validation.
    const entrees: Record<string, unknown> = {
      modifierMonProfil: { nom: "Intrus" },
      modifierProfilMembre: { compteId: cible, nom: "Intrus" },
      changerOrdreAffichage: { compteId: cible, ordre: 1 },
      lireAnnuaire: {},
    };
    await expect(action(nom in entrees ? entrees[nom] : cible), nom).resolves.toMatchObject({
      ok: false,
    });
  }
  const contenu = await image().jpeg().toBuffer();
  for (const { url, methode, traiter } of privees) {
    const reponse = (await traiter(
      methode === "POST" ? envoi(contenu) : new Request("https://site.example.test/x"),
      { params: Promise.resolve({ id: photoId }) },
    )) as Response;
    expect(reponse.status, url).toBe(401);
  }
  expect(await etat()).toBe(avant);
});
