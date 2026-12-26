// Contrôle d'accès global : TOUTES les actions « use server » et TOUTES les routes des
// sponsors refusent sans session, avec un compte désactivé et avec un compte actif non
// habilité. La liste est lue sur le disque : une nouvelle action ou route est couverte
// d'office. Les seules routes qui répondent sans session sont déclarées dans HORS_SESSION.
import {
  administrateur,
  contactSponsor,
  contrepartie,
  demandePartenariat,
  echange,
  engagement,
  entreprise,
  logoSponsor,
  objectifSponsoring,
  pieceSponsor,
  responsable,
  sansCommission,
  seConnecter,
  seDeconnecter,
  tresorier,
  versement,
  viderSponsors,
} from "./helpers";

import { randomBytes } from "node:crypto";
import { mkdir, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, resolve, sep } from "node:path";
import { revalidatePath } from "next/cache";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/server/db";
import { DROITS_INSUFFISANTS } from "@/server/projet/droits";
import { obtenirStockage } from "@/server/projet/stockage";
import { ETAPES_SPONSOR } from "@/server/sponsors/constantes";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const RACINE = resolve(__dirname, "../../..");
const MODULE = "src/server/sponsors";
const DOSSIER_ACTIONS = `${MODULE}/actions`;
const DOSSIER_ROUTES = "src/app/api/sponsors";
const METHODES = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];
const REFUS = { ok: false, erreurs: { _global: ["Accès refusé."] } };
const REFUS_DROITS = { ok: false, erreurs: { _global: [DROITS_INSUFFISANTS] } };

/** Routes qui ne dépendent d'aucune session : toute autre doit refuser. */
const HORS_SESSION: Record<string, string> = {
  "GET /api/sponsors/logo/[id]":
    "PUBLIQUE : le site affiche les logos des sponsors confirmés, avec logo et non retirés ; 404 pour les autres.",
  "POST /api/sponsors/rappels":
    "À SECRET : appelée par un planificateur avec `Authorization: Bearer <CRON_SECRET>` ; une session ne l'ouvre pas.",
};

async function fichiers(dossier: string): Promise<string[]> {
  const entrees = await readdir(join(RACINE, dossier), { recursive: true, withFileTypes: true });
  return entrees
    .filter((entree) => entree.isFile() && /\.tsx?$/.test(entree.name))
    .map((entree) => join(entree.parentPath, entree.name))
    .sort();
}

const court = (chemin: string) => relative(RACINE, chemin).split(sep).join("/");

type Fonction = (...entrees: unknown[]) => Promise<unknown>;

const actions: { nom: string; fonction: string; action: Fonction }[] = [];
const directivesMalPlacees: string[] = [];
for (const chemin of await fichiers(MODULE)) {
  const serveur = /^["']use server["'];/m.test(await readFile(chemin, "utf8"));
  // Une action hors de `actions/`, ou un fichier d'actions sans directive, échapperait.
  if (serveur !== court(chemin).startsWith(`${DOSSIER_ACTIONS}/`)) {
    directivesMalPlacees.push(court(chemin));
    continue;
  }
  if (!serveur) continue;
  const exports: Record<string, unknown> = await import(/* @vite-ignore */ chemin);
  for (const [fonction, valeur] of Object.entries(exports)) {
    actions.push({ nom: `${court(chemin)} › ${fonction}`, fonction, action: valeur as Fonction });
  }
}

type Gestionnaire = (
  request: Request,
  contexte: { params: Promise<Record<string, string>> },
) => Promise<Response>;

interface Route {
  nom: string;
  url: string;
  methode: string;
  route: Gestionnaire;
}

const routes: Route[] = [];
for (const chemin of await fichiers(DOSSIER_ROUTES)) {
  if (!/[\\/]route\.tsx?$/.test(chemin)) continue;
  const exports: Record<string, unknown> = await import(/* @vite-ignore */ chemin);
  const url = court(chemin).replace(/^src\/app|\/route\.tsx?$/g, "");
  for (const methode of METHODES) {
    if (typeof exports[methode] !== "function") continue;
    routes.push({ nom: `${methode} ${url}`, url, methode, route: exports[methode] as Gestionnaire });
  }
}
const protegees = routes.filter(({ nom }) => !(nom in HORS_SESSION));

function routeNommee(nom: string): Route {
  const trouvee = routes.find((route) => route.nom === nom);
  if (!trouvee) throw new Error(`Route absente : ${nom}`);
  return trouvee;
}

let stockage = "";
/** Identifiants réels : une action ou une route sans garde aurait de quoi répondre. */
let ids: Record<string, string> = {};

beforeAll(async () => {
  stockage = await mkdtemp(join(tmpdir(), "acces-sponsors-"));
  vi.stubEnv("STORAGE_DIR", stockage);
  vi.stubEnv("CRON_SECRET", randomBytes(32).toString("hex"));
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(stockage, { recursive: true, force: true });
});

beforeEach(async () => {
  await viderSponsors();
  await rm(stockage, { recursive: true, force: true });
  await mkdir(stockage);
  const { id: auteurId } = await administrateur();
  const { id: entrepriseId } = await entreprise({
    creeParId: auteurId,
    porteurId: auteurId,
    raisonSociale: "SECRET Société Fictive",
  });
  await engagement({ entrepriseId });
  await objectifSponsoring(2000, auteurId);
  const { id: versementId } = await versement({ entrepriseId });
  const piece = await pieceSponsor({ versementId, auteurId, nomOrigine: "SECRET.pdf" });
  ids = {
    compteId: auteurId,
    entrepriseId,
    contactId: (await contactSponsor({ entrepriseId })).id,
    versementId,
    pieceId: piece.id,
    echangeId: (await echange({ entrepriseId, auteurId, relanceLe: "2026-01-15" })).id,
    contrepartieId: (await contrepartie({ entrepriseId })).id,
    demandeId: (await demandePartenariat()).id,
    logoId: (await logoSponsor({ entrepriseId })).id,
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
  await db.compteComite.update({
    where: { id: compte.id },
    data: { actif: false, sponsoring: true },
  });
}

const SESSIONS = [
  { cas: "sans session", ouvrir: async () => seDeconnecter() },
  { cas: "compte désactivé", ouvrir: seConnecterPuisDesactiver },
];

const NON_HABILITES = [
  { cas: "compte simple", creer: () => sansCommission() },
  { cas: "trésorier", creer: () => tresorier() },
  { cas: "responsable de la commission sponsoring", creer: () => responsable("sponsoring-partenariats") },
];

/** Identifiant réel que l'URL attend. */
function idPour(url: string): string {
  if (url.includes("/logo/[id]")) return ids.logoId;
  return url.includes("/pieces/[id]") ? ids.pieceId : ids.entrepriseId;
}

function appeler(
  { url, methode, route }: Route,
  id: string = idPour(url),
  entetes: Record<string, string> = {},
): Promise<Response> {
  let corps: FormData | undefined;
  if (!["GET", "HEAD"].includes(methode)) {
    corps = new FormData();
    corps.set("fichier", new File(["texte fictif"], "fictif.png", { type: "image/png" }));
  }
  // Même origine : la requête doit arriver jusqu'au contrôle de session.
  const parent = url.endsWith("/pieces") ? `?versementId=${ids.versementId}` : "";
  const request = new Request(`http://localhost${url.replace("[id]", id)}${parent}`, {
    method: methode,
    body: corps,
    headers: { origin: "http://localhost", host: "localhost", ...entetes },
  });
  return route(request, { params: Promise.resolve({ id }) });
}

async function verifierAucunEffet(avant: Record<string, unknown>): Promise<void> {
  expect(await photographier()).toEqual(avant);
  expect(await readdir(stockage)).toEqual([]);
  expect(revalidatePath).not.toHaveBeenCalled();
}

async function verifierRefusRoute(cible: Route, status: number, refus: object): Promise<void> {
  const reponse = await appeler(cible);
  expect(reponse.headers.get("content-disposition")).toBeNull();
  if (cible.methode === "HEAD") {
    // HEAD est fermé à tous, session ou non : 405 sans corps.
    expect(reponse.status).toBe(405);
    expect(reponse.body).toBeNull();
  } else {
    expect(reponse.status).toBe(status);
    await expect(reponse.json()).resolves.toEqual(refus);
  }
}

it("trouve les actions et les routes, et les routes déclarées hors session existent", () => {
  expect(directivesMalPlacees).toEqual([]);
  expect(actions.length).toBeGreaterThan(0);
  expect(actions.filter(({ action }) => typeof action !== "function")).toEqual([]);
  expect(protegees.length).toBeGreaterThan(0);
  expect(routes.map(({ nom }) => nom)).toEqual(expect.arrayContaining(Object.keys(HORS_SESSION)));
});

it("témoin : la session simulée est bien reconnue", async () => {
  await seConnecter(await administrateur());
  const { lireTableauSponsoring } = await import("@/server/sponsors/actions/tableau");
  await expect(lireTableauSponsoring()).resolves.toMatchObject({ ok: true });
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

  it.each(protegees)("$nom refuse", async (cible) => {
    await ouvrir();
    const avant = await photographier();
    await verifierRefusRoute(cible, 401, REFUS);
    await verifierAucunEffet(avant);
  });
});

describe.each(NON_HABILITES)("compte actif non habilité : $cas", ({ creer }) => {
  const fermees = actions.filter(({ fonction }) => fonction !== "lireIndicateurSponsoring");

  it.each(fermees)("$nom refuse sans rien renvoyer", async ({ action }) => {
    await seConnecter(await creer());
    const avant = await photographier();
    await expect(action()).resolves.toEqual(REFUS_DROITS);
    for (const entree of Object.values(ids)) {
      await expect(action(entree)).resolves.toEqual(REFUS_DROITS);
    }
    await verifierAucunEffet(avant);
  });

  it("lireIndicateurSponsoring ne renvoie que deux nombres", async () => {
    await seConnecter(await creer());
    const avant = await photographier();
    const { lireIndicateurSponsoring } = await import("@/server/sponsors/actions/tableau");
    await expect(lireIndicateurSponsoring()).resolves.toStrictEqual({
      ok: true,
      nombreConfirmes: 0,
      pourcentageObjectif: 0,
    });
    await verifierAucunEffet(avant);
  });

  it.each(protegees)("$nom refuse", async (cible) => {
    await seConnecter(await creer());
    const avant = await photographier();
    await verifierRefusRoute(cible, 403, REFUS_DROITS);
    await verifierAucunEffet(avant);
  });
});

describe("GET /api/sponsors/logo/[id], route publique", () => {
  /** Écrit les fichiers du logo : sans eux, tout répondrait 404. */
  async function ecrireFichiers(): Promise<void> {
    const declinaisons = await db.declinaisonLogo.findMany({ where: { logoId: ids.logoId } });
    for (const { nomStockage } of declinaisons) {
      await obtenirStockage().ecrire(nomStockage, Buffer.from("image fictive"));
    }
  }
  const demander = () => appeler(routeNommee("GET /api/sponsors/logo/[id]"));
  const placer = (data: { etape: (typeof ETAPES_SPONSOR)[number]; masqueeDuSite?: boolean }) =>
    db.entreprise.update({ where: { id: ids.entrepriseId }, data });

  it("témoin : sert le logo d'un sponsor public, sans session", async () => {
    await ecrireFichiers();
    await placer({ etape: "CONFIRME" });
    const reponse = await demander();
    expect(reponse.status).toBe(200);
    expect(reponse.headers.get("content-type")).toBe("image/webp");
    // Lu jusqu'au bout : le fichier ne reste pas ouvert.
    await reponse.arrayBuffer();
  });

  it.each([
    ...ETAPES_SPONSOR.filter((etape) => etape !== "CONFIRME").map((etape) => ({
      cas: etape,
      etape,
      masqueeDuSite: false,
    })),
    { cas: "CONFIRME mais retiré du site", etape: "CONFIRME" as const, masqueeDuSite: true },
  ])("répond 404 pour un sponsor non public : $cas", async ({ etape, masqueeDuSite }) => {
    await ecrireFichiers();
    await placer({ etape, masqueeDuSite });
    for (const { ouvrir } of SESSIONS) {
      await ouvrir();
      expect((await demander()).status).toBe(404);
    }
  });

  it("répond 404 à l'identifiant de l'entreprise", async () => {
    await ecrireFichiers();
    await placer({ etape: "CONFIRME" });
    const cible = routeNommee("GET /api/sponsors/logo/[id]");
    expect((await appeler(cible, ids.entrepriseId)).status).toBe(404);
  });
});

describe("POST /api/sponsors/rappels, route à secret", () => {
  const rappels = () => routeNommee("POST /api/sponsors/rappels");

  it.each([
    ...SESSIONS,
    { cas: "administrateur connecté", ouvrir: async () => seConnecter(await administrateur()) },
  ])("refuse sans jeton ou avec un mauvais jeton : $cas", async ({ ouvrir }) => {
    await ouvrir();
    const avant = await photographier();
    const essais: Record<string, string>[] = [
      {},
      { authorization: `Bearer ${randomBytes(32).toString("hex")}` },
    ];
    for (const entetes of essais) {
      const reponse = await appeler(rappels(), undefined, entetes);
      expect(reponse.status).toBe(401);
      await expect(reponse.json()).resolves.toEqual(REFUS);
    }
    await verifierAucunEffet(avant);
  });

  it("témoin : avec le jeton, sans session, traite la relance due", async () => {
    const reponse = await appeler(rappels(), undefined, {
      authorization: `Bearer ${process.env.CRON_SECRET}`,
    });
    expect(reponse.status).toBe(200);
    await expect(reponse.json()).resolves.toStrictEqual({ ok: true, notifications: 1 });
  });
});
