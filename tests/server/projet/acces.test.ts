// Contrôle d'accès global : TOUTES les actions « use server » et TOUTES les routes du
// projet et des documents refusent sans session et avec un compte désactivé. La liste est
// lue sur le disque : une nouvelle action ou route est couverte d'office.
import {
  activite,
  administrateur,
  commentaire,
  compteRendu,
  depense,
  document,
  dossierDocument,
  jalon,
  ligneBudget,
  pieceJointe,
  seConnecter,
  seDeconnecter,
  viderDocuments,
} from "../documents/helpers";

import { randomBytes } from "node:crypto";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, resolve, sep } from "node:path";
import { revalidatePath } from "next/cache";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/server/db";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const RACINE = resolve(__dirname, "../../..");
const DOSSIERS_ACTIONS = ["src/server/projet/actions", "src/server/documents/actions"];
const DOSSIERS_ROUTES = [
  "src/app/api/projet",
  "src/app/api/documents",
  "src/app/api/planificateur",
];
const METHODES = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];
const REFUS = { ok: false, erreurs: { _global: ["Accès refusé."] } };

async function fichiers(dossier: string): Promise<string[]> {
  const entrees = await readdir(join(RACINE, dossier), { recursive: true, withFileTypes: true });
  return entrees
    .filter((entree) => entree.isFile() && /\.tsx?$/.test(entree.name))
    .map((entree) => join(entree.parentPath, entree.name))
    .sort();
}

const court = (chemin: string) => relative(RACINE, chemin).split(sep).join("/");

type Fonction = (...entrees: unknown[]) => Promise<unknown>;

const actions: { nom: string; action: Fonction }[] = [];
const sansDirective: string[] = [];
for (const chemin of (await Promise.all(DOSSIERS_ACTIONS.map(fichiers))).flat()) {
  if (!/^["']use server["'];/.test(await readFile(chemin, "utf8"))) {
    sansDirective.push(court(chemin));
    continue;
  }
  const exports: Record<string, unknown> = await import(/* @vite-ignore */ chemin);
  for (const [nom, valeur] of Object.entries(exports)) {
    actions.push({ nom: `${court(chemin)} › ${nom}`, action: valeur as Fonction });
  }
}

type Gestionnaire = (
  request: Request,
  contexte: { params: Promise<Record<string, string>> },
) => Promise<Response>;

const routes: { nom: string; url: string; methode: string; route: Gestionnaire }[] = [];
for (const chemin of (await Promise.all(DOSSIERS_ROUTES.map(fichiers))).flat()) {
  if (!/[\\/]route\.tsx?$/.test(chemin)) continue;
  const exports: Record<string, unknown> = await import(/* @vite-ignore */ chemin);
  const url = court(chemin).replace(/^src\/app|\/route\.tsx?$/g, "");
  for (const methode of METHODES) {
    if (typeof exports[methode] !== "function") continue;
    routes.push({ nom: `${methode} ${url}`, url, methode, route: exports[methode] as Gestionnaire });
  }
}

let stockage = "";
/** Identifiants réels : une action ou une route sans garde aurait de quoi répondre. */
let ids: Record<string, string> = {};

beforeAll(async () => {
  stockage = await mkdtemp(join(tmpdir(), "acces-"));
  vi.stubEnv("STORAGE_DIR", stockage);
  vi.stubEnv("CRON_SECRET", randomBytes(32).toString("hex"));
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(stockage, { recursive: true, force: true });
});

beforeEach(async () => {
  await viderDocuments();
  const { id: auteurId } = await administrateur();
  const { id: activiteId } = await activite({ auteurId, titre: "SECRET activité" });
  const { id: ligneId } = await ligneBudget({ auteurId, libelle: "SECRET ligne" });
  ids = {
    activiteId,
    ligneId,
    commentaireId: (await commentaire({ auteurId, activiteId, texte: "SECRET" })).id,
    jalonId: (await jalon({ titre: "SECRET jalon" })).id,
    compteRenduId: (await compteRendu({ auteurId, titre: "SECRET réunion" })).id,
    depenseId: (await depense({ ligneId, saisieParId: auteurId, libelle: "SECRET" })).id,
    pieceId: (await pieceJointe({ auteurId, activiteId, nomOrigine: "SECRET.pdf" })).id,
    documentId: (await document({ auteurId, titre: "SECRET document" })).id,
    dossierId: (await dossierDocument({ auteurId, nom: "SECRET dossier" })).id,
  };
  vi.mocked(revalidatePath).mockClear();
});

/** Contenu de toutes les tables. */
async function photographier(): Promise<Record<string, unknown>> {
  const tables = await db.$queryRawUnsafe<{ name: string }[]>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  );
  const contenu: Record<string, unknown> = {};
  for (const { name } of tables) {
    contenu[name] = await db.$queryRawUnsafe(`SELECT * FROM "${name}"`);
  }
  return contenu;
}

/** Session ouverte par un compte qui avait tous les droits, puis désactivé. */
async function seConnecterPuisDesactiver(): Promise<void> {
  const compte = await administrateur({ tresorerie: true });
  await seConnecter(compte);
  await db.compteComite.update({ where: { id: compte.id }, data: { actif: false } });
}

const SESSIONS = [
  { cas: "sans session", ouvrir: async () => seDeconnecter() },
  { cas: "compte désactivé", ouvrir: seConnecterPuisDesactiver },
];

function appeler({ url, methode, route }: (typeof routes)[number]): Promise<Response> {
  const id = url.startsWith("/api/documents") ? ids.documentId : ids.pieceId;
  let corps: FormData | undefined;
  if (!["GET", "HEAD"].includes(methode)) {
    corps = new FormData();
    corps.set("fichier", new File(["texte fictif"], "fictif.txt", { type: "text/plain" }));
    corps.set("titre", "Titre fictif");
    corps.set("espace", "commun");
  }
  // Même origine : la requête doit arriver jusqu'au contrôle de session.
  const request = new Request(
    `http://localhost${url.replace("[id]", id)}?activiteId=${ids.activiteId}`,
    {
      method: methode,
      body: corps,
      headers: { origin: "http://localhost", host: "localhost" },
    },
  );
  return route(request, { params: Promise.resolve({ id }) });
}

async function verifierAucunEffet(avant: Record<string, unknown>): Promise<void> {
  expect(await photographier()).toEqual(avant);
  expect(await readdir(stockage)).toEqual([]);
  expect(revalidatePath).not.toHaveBeenCalled();
}

it("trouve les actions et les routes, chaque fichier d'actions étant « use server »", () => {
  expect(sansDirective).toEqual([]);
  expect(actions.length).toBeGreaterThan(0);
  expect(routes.length).toBeGreaterThan(0);
  for (const dossier of DOSSIERS_ACTIONS) {
    expect(actions.some(({ nom }) => nom.startsWith(dossier))).toBe(true);
  }
  expect(actions.filter(({ action }) => typeof action !== "function")).toEqual([]);
});

it("témoin : la session simulée est bien reconnue", async () => {
  await seConnecter(await administrateur());
  const { lireTableauDeBord } = await import("@/server/projet/actions/lectures");
  await expect(lireTableauDeBord()).resolves.toMatchObject({ ok: true });
});

describe.each(SESSIONS)("$cas", ({ ouvrir }) => {
  it.each(actions)("$nom refuse", async ({ action }) => {
    await ouvrir();
    const avant = await photographier();
    // Sans entrée, puis avec un identifiant réel : la session est contrôlée avant tout.
    await expect(action()).resolves.toEqual(REFUS);
    for (const entree of Object.values(ids)) {
      await expect(action(entree)).resolves.toEqual(REFUS);
    }
    await verifierAucunEffet(avant);
  });

  it.each(routes)("$nom refuse", async (cible) => {
    await ouvrir();
    const avant = await photographier();
    const reponse = await appeler(cible);
    expect(reponse.headers.get("content-disposition")).toBeNull();
    if (cible.methode === "HEAD") {
      // HEAD est fermé à tous, session ou non : 405 sans corps.
      expect(reponse.status).toBe(405);
      expect(reponse.body).toBeNull();
    } else {
      expect(reponse.status).toBe(401);
      await expect(reponse.json()).resolves.toEqual(REFUS);
    }
    await verifierAucunEffet(avant);
  });
});

it("refuse la route des rappels sans jeton, même à un administrateur connecté", async () => {
  const rappels = routes.find(({ url }) => url === "/api/projet/rappels");
  expect(rappels).toBeDefined();
  await seConnecter(await administrateur());
  const avant = await photographier();
  expect((await appeler(rappels!)).status).toBe(401);
  await verifierAucunEffet(avant);
});
