// Contrôle d'accès global de la communication : TOUTES les actions « use server » et TOUTES
// les routes, lues sur le disque, refusent sans session et avec un compte désactivé. Une
// nouvelle action ou route est couverte d'office : la rendre publique oblige à l'inscrire
// dans les listes ci-dessous, avec sa preuve. Les profils : `../profils/acces.test.ts`.
import { administrateur, seConnecter, seDeconnecter, viderCommunication } from "./helpers";

import { createHmac, randomBytes } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import { revalidatePath } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { reinitialiserDebitDesabonnement } from "@/server/communication/desabonnement/debit";
import { signerDesabonnement } from "@/server/communication/desabonnement/jeton";
import { definirMailer, mailerConsole } from "@/server/courriels";
import { db } from "@/server/db";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const RACINE = resolve(__dirname, "../../..");
const DOSSIER_ACTIONS = "src/server/communication/actions";
const DOSSIER_ROUTES = "src/app/api/communication";
const METHODES = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];
const REFUS = { ok: false, erreurs: { _global: ["Accès refusé."] } };

/** Actions sans session. */
const ACTIONS_PUBLIQUES: Record<string, string> = {
  "src/server/communication/actions/desabonnement.ts › seDesabonner":
    "Le destinataire d'un e-mail n'a pas de compte : le jeton signé (HMAC) fait foi.",
};
/** Routes sans session. Chacune a sa preuve propre, vérifiée plus bas. */
const ROUTES_PUBLIQUES: Record<string, string> = {
  "GET /api/communication/whatsapp":
    "Appelée par Meta à l'enregistrement : jeton WHATSAPP_VERIFY_TOKEN.",
  "HEAD /api/communication/whatsapp": "Fermée : 405 sans corps, sans rien lire.",
  "POST /api/communication/whatsapp":
    "Appelée par Meta : signature du corps avec WHATSAPP_APP_SECRET.",
  "POST /api/communication/file":
    "Appelée par un planificateur : jeton CRON_SECRET, jamais de session.",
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

const actions: { nom: string; action: Fonction }[] = [];
const sansDirective: string[] = [];
for (const chemin of await fichiers(DOSSIER_ACTIONS)) {
  if (!/^["']use server["'];/.test(await readFile(chemin, "utf8"))) {
    sansDirective.push(court(chemin));
    continue;
  }
  const exports: Record<string, unknown> = await import(/* @vite-ignore */ chemin);
  for (const [nom, valeur] of Object.entries(exports)) {
    actions.push({ nom: `${court(chemin)} › ${nom}`, action: valeur as Fonction });
  }
}

type Gestionnaire = (request: Request) => Promise<Response> | Response;

const routes: { nom: string; url: string; methode: string; route: Gestionnaire }[] = [];
for (const chemin of await fichiers(DOSSIER_ROUTES)) {
  if (!/[\\/]route\.tsx?$/.test(chemin)) continue;
  const exports: Record<string, unknown> = await import(/* @vite-ignore */ chemin);
  const url = court(chemin).replace(/^src\/app|\/route\.tsx?$/g, "");
  for (const methode of METHODES) {
    if (typeof exports[methode] !== "function") continue;
    routes.push({ nom: `${methode} ${url}`, url, methode, route: exports[methode] as Gestionnaire });
  }
}

const CRON = randomBytes(32).toString("hex");
const SECRET_META = randomBytes(16).toString("hex");
const JETON_META = randomBytes(32).toString("hex");

const envoyer = vi.fn(async () => {});
/** Identifiants réels : une action ou une route sans garde aurait de quoi répondre. */
let ids: Record<"campagneId" | "ligneId" | "modeleId" | "contactId" | "compteId", string>;

beforeEach(async () => {
  await viderCommunication();
  reinitialiserDebitDesabonnement();
  vi.stubEnv("APP_URL", "https://site.example.test");
  vi.stubEnv("CRON_SECRET", CRON);
  vi.stubEnv("DESABONNEMENT_SECRET", randomBytes(32).toString("hex"));
  vi.stubEnv("WHATSAPP_APP_SECRET", SECRET_META);
  vi.stubEnv("WHATSAPP_VERIFY_TOKEN", JETON_META);
  definirMailer({ envoyer });
  envoyer.mockClear();

  const { id: compteId } = await administrateur();
  const { id: modeleId } = await db.modeleMessage.create({
    data: {
      nom: "SECRET modèle",
      canal: "EMAIL",
      categorie: "PRATIQUE",
      objet: "Objet",
      corps: "Corps.",
    },
  });
  const { id: campagneId } = await db.campagne.create({
    data: {
      nom: "SECRET campagne",
      canal: "EMAIL",
      categorie: "PRATIQUE",
      objet: "Objet",
      corps: "Corps.",
      typeCible: "COMITE",
      filtres: { type: "COMITE", selection: "TOUS" },
      auteurId: compteId,
      statut: "EN_COURS",
    },
  });
  // En attente : un traitement non autorisé de la file l'enverrait.
  const { id: ligneId } = await db.destinataireCampagne.create({
    data: {
      campagneId,
      cle: "secret@example.test",
      nomAffiche: "SECRET destinataire",
      email: "secret@example.test",
      variables: {},
      statut: "EN_ATTENTE",
      identifiantExterne: "wamid.fictif",
    },
  });
  const { id: contactId } = await db.contactCommunication.create({
    data: { email: "secret@example.test" },
  });
  ids = { campagneId, ligneId, modeleId, contactId, compteId };
  vi.mocked(revalidatePath).mockClear();
});
afterEach(() => {
  vi.unstubAllEnvs();
  definirMailer(mailerConsole);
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

async function verifierAucunEffet(avant: Record<string, unknown>): Promise<void> {
  expect(await photographier()).toEqual(avant);
  expect(envoyer).not.toHaveBeenCalled();
  expect(revalidatePath).not.toHaveBeenCalled();
}

/** Session ouverte par un compte qui avait tous les droits, puis désactivé. */
async function seConnecterPuisDesactiver(): Promise<void> {
  const compte = await administrateur();
  await seConnecter(compte);
  await db.compteComite.update({ where: { id: compte.id }, data: { actif: false } });
}

const SESSIONS = [
  { cas: "sans session", ouvrir: async () => seDeconnecter() },
  { cas: "compte désactivé", ouvrir: seConnecterPuisDesactiver },
];

interface Demande {
  requete?: string;
  entetes?: Record<string, string>;
  corps?: string;
}

async function appeler(
  { url, methode, route }: (typeof routes)[number],
  { requete, entetes, corps = "{}" }: Demande = {},
): Promise<Response> {
  return route(
    new Request(`http://localhost${url}${requete ?? `?campagneId=${ids.campagneId}`}`, {
      method: methode,
      body: ["GET", "HEAD"].includes(methode) ? undefined : corps,
      headers: { origin: "http://localhost", host: "localhost", ...entetes },
    }),
  );
}

function routeDe(nom: string) {
  const trouvee = routes.find((r) => r.nom === nom);
  if (!trouvee) throw new Error(`Route absente : ${nom}`);
  return trouvee;
}

it("trouve les actions et les routes ; chaque point public existe et est justifié", () => {
  expect(sansDirective).toEqual([]);
  expect(actions.filter(({ action }) => typeof action !== "function")).toEqual([]);
  expect(actions.length).toBeGreaterThan(Object.keys(ACTIONS_PUBLIQUES).length);
  for (const [liste, presents] of [
    [ACTIONS_PUBLIQUES, actions],
    [ROUTES_PUBLIQUES, routes],
  ] as const) {
    for (const [nom, justification] of Object.entries(liste)) {
      expect(presents.map((p) => p.nom)).toContain(nom);
      expect(justification.length).toBeGreaterThan(20);
    }
  }
});

it("témoin : la session simulée est bien reconnue", async () => {
  await seConnecter(await administrateur());
  const { listerModeles } = await import("@/server/communication/actions/modeles");
  await expect(listerModeles()).resolves.toMatchObject({ ok: true });
});

describe.each(SESSIONS)("$cas", ({ ouvrir }) => {
  it.each(actions.filter(({ nom }) => !(nom in ACTIONS_PUBLIQUES)))(
    "$nom refuse",
    async ({ action }) => {
      await ouvrir();
      const avant = await photographier();
      // Sans entrée, avec chaque identifiant réel, puis avec un objet qui les porte tous.
      const { campagneId, ligneId, modeleId, compteId } = ids;
      const objet = {
        id: modeleId,
        campagneId,
        destinataireId: ligneId,
        compteId,
        contact: "secret@example.test",
        motif: "Demande fictive",
      };
      for (const entree of [undefined, objet, ...Object.values(ids)]) {
        await expect(action(entree)).resolves.toEqual(REFUS);
      }
      await verifierAucunEffet(avant);
    },
  );

  it.each(routes.filter(({ nom }) => !(nom in ROUTES_PUBLIQUES)))("$nom refuse", async (cible) => {
    await ouvrir();
    const avant = await photographier();
    const reponse = await appeler(cible);
    expect(reponse.status).toBe(401);
    expect(reponse.headers.get("content-disposition")).toBeNull();
    await expect(reponse.json()).resolves.toEqual(REFUS);
    await verifierAucunEffet(avant);
  });
});

describe("points publics sans leur preuve", () => {
  it("seDesabonner : un jeton absent, nu ou falsifié ne désabonne personne", async () => {
    const { seDesabonner } = await import("@/server/communication/actions/desabonnement");
    const avant = await photographier();
    const faux = `${ids.contactId}.${"A".repeat(43)}`;
    for (const jeton of [undefined, "", ids.contactId, faux]) {
      // Même réponse que pour un jeton valide, à dessein.
      await expect(seDesabonner(jeton)).resolves.toMatchObject({ ok: true });
      await verifierAucunEffet(avant);
    }
    // Témoin : avec la preuve, l'action agit.
    await seDesabonner(signerDesabonnement(ids.contactId));
    expect(await photographier()).not.toEqual(avant);
  });

  it("webhook : sans jeton ni signature valides, même connecté, rien ne se passe", async () => {
    await seConnecter(await administrateur());
    const avant = await photographier();
    const get = routeDe("GET /api/communication/whatsapp");
    for (const jeton of ["", "faux"]) {
      const requete = `?hub.mode=subscribe&hub.verify_token=${jeton}&hub.challenge=123`;
      expect((await appeler(get, { requete })).status).toBe(401);
    }
    expect((await appeler(routeDe("HEAD /api/communication/whatsapp"))).status).toBe(405);

    const statut = { id: "wamid.fictif", status: "read", timestamp: "1" };
    const corps = JSON.stringify({
      object: "whatsapp_business_account",
      entry: [{ changes: [{ field: "messages", value: { statuses: [statut] } }] }],
    });
    const post = routeDe("POST /api/communication/whatsapp");
    const signer = (secret: string) => ({
      "x-hub-signature-256": `sha256=${createHmac("sha256", secret).update(corps).digest("hex")}`,
    });
    expect((await appeler(post, { corps })).status).toBe(401);
    expect((await appeler(post, { corps, entetes: signer("autre secret") })).status).toBe(401);
    await verifierAucunEffet(avant);

    // Témoin : avec la preuve, la route agit.
    expect((await appeler(post, { corps, entetes: signer(SECRET_META) })).status).toBe(200);
    expect(await photographier()).not.toEqual(avant);
  });

  it("file : sans CRON_SECRET, même un administrateur connecté est refusé", async () => {
    await seConnecter(await administrateur());
    const avant = await photographier();
    const file = routeDe("POST /api/communication/file");
    expect((await appeler(file)).status).toBe(401);
    const faux = { authorization: "Bearer faux" };
    expect((await appeler(file, { entetes: faux })).status).toBe(401);
    await verifierAucunEffet(avant);

    // Témoin : avec la preuve, la file envoie la ligne en attente.
    const entetes = { authorization: `Bearer ${CRON}` };
    expect((await appeler(file, { entetes })).status).toBe(200);
    expect(envoyer).toHaveBeenCalledTimes(1);
  });
});
