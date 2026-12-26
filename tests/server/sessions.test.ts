// Révocation des sessions : un jeton copié puis rejoué après une déconnexion, une
// désactivation ou un changement de mot de passe n'ouvre plus rien. Le balayage lit les
// actions et les routes sur le disque : une nouvelle est couverte d'office, et la rendre
// publique oblige à l'inscrire dans les listes ci-dessous.
import {
  administrateur,
  enTetesSimules,
  membre,
  MOT_DE_PASSE_TEST,
  seConnecter,
  seDeconnecter,
  viderDocuments,
} from "./documents/helpers";
import { deposer, fermerStockage, ouvrirStockage, telecharger } from "./documents/fichiers";
import { passeParLaGarde } from "./helpers/garde-pages";

import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET as exporter } from "@/app/api/admin/export/route";
import { exigerCompte } from "@/components/admin/garde";
import * as actionsComptes from "@/server/actions/comptes";
import { connecterComite, deconnecterComite } from "@/server/actions/session";
import { compteConnecte, requireAdmin, requireAdministrateur } from "@/server/auth/garde";
import { DUREES_MS } from "@/server/auth/jetons";
import { fermerSession, nomCookie, porteurDeSession } from "@/server/auth/session";
import { db } from "@/server/db";
import { AccesRefuseError } from "@/server/erreurs";
import { profilConnecte } from "@/server/projet/profil";

vi.mock("next/headers", async () => (await import("./documents/helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const RACINE = resolve(__dirname, "../..");
const REFUS = { ok: false, erreurs: { _global: ["Accès refusé."] } };
const NOUVEAU = `nouveau-${randomBytes(12).toString("hex")}`;

type Compte = Awaited<ReturnType<typeof administrateur>>;

async function jetonCourant(): Promise<string> {
  const jeton = (await enTetesSimules.cookies()).get(nomCookie("session"))?.value;
  if (!jeton) throw new Error("Aucune session ouverte.");
  return jeton;
}

/** Présente ce jeton et lui seul, comme le ferait un voleur depuis un autre appareil. */
async function rejouer(jeton: string): Promise<void> {
  seDeconnecter();
  (await enTetesSimules.cookies()).set(nomCookie("session"), jeton);
}

async function ouvrir(compte: { id: string }): Promise<string> {
  await seConnecter(compte);
  return jetonCourant();
}

const identifiant = (jeton: string) => jeton.split(".")[1];
const revoquees = async () => (await db.sessionRevoquee.findMany()).map(({ id }) => id).sort();
const deconnexions = () => db.journalAudit.count({ where: { action: "deconnexion" } });

let stockage = "";
let erreurConsole: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  await viderDocuments();
  await db.sessionRevoquee.deleteMany();
  stockage = await ouvrirStockage();
  erreurConsole = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await fermerStockage(stockage);
});

function avancer(ms: number) {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + ms });
}

/** Chaque voie d'accès au comité : garde, page, action, route d'API, route de fichier. */
async function attendreRefusPartout(documentId: string): Promise<void> {
  await expect(compteConnecte()).resolves.toBeNull();
  await expect(profilConnecte()).resolves.toBeNull();
  await expect(requireAdmin()).rejects.toBeInstanceOf(AccesRefuseError);
  await expect(requireAdministrateur()).rejects.toThrow("Accès refusé.");
  await expect(exigerCompte()).rejects.toMatchObject({
    digest: expect.stringContaining("/admin/connexion?motif=expiree"),
  });
  await expect(actionsComptes.listerComptes()).resolves.toEqual(REFUS);
  const export_ = await exporter(
    new Request("http://localhost/api/admin/export?type=participants"),
  );
  expect(export_.status).toBe(401);
  const fichier = await telecharger(documentId);
  expect(fichier.status).toBe(401);
  expect(fichier.headers.get("content-disposition")).toBeNull();
  await expect(fichier.json()).resolves.toEqual(REFUS);
}

/** Témoin du précédent : le même jeton, tant qu'il est valable, ouvre tout. */
async function attendreAccesPartout(documentId: string): Promise<void> {
  await expect(exigerCompte()).resolves.toMatchObject({ role: "ADMINISTRATEUR" });
  await expect(actionsComptes.listerComptes()).resolves.toMatchObject({ ok: true });
  const export_ = await exporter(
    new Request("http://localhost/api/admin/export?type=participants"),
  );
  expect(export_.status).toBe(200);
  const fichier = await telecharger(documentId);
  expect(fichier.status).toBe(200);
  // Lu en entier : le fichier est refermé avant la suppression du stockage.
  expect((await fichier.arrayBuffer()).byteLength).toBeGreaterThan(0);
}

describe("jeton copié", { timeout: 20_000 }, () => {
  async function preparer(): Promise<{ compte: Compte; jeton: string; documentId: string }> {
    const compte = await administrateur();
    const jeton = await ouvrir(compte);
    const { statut, corps } = await deposer();
    expect(statut).toBe(201);
    await rejouer(jeton);
    await attendreAccesPartout(corps.id);
    return { compte, jeton, documentId: corps.id };
  }

  it("est refusé partout après la déconnexion", async () => {
    const { jeton, documentId } = await preparer();
    await expect(deconnecterComite()).resolves.toEqual({ ok: true });
    await rejouer(jeton);
    await attendreRefusPartout(documentId);
    await expect(porteurDeSession()).resolves.toBeNull();
  });

  const autreAdministrateur = async (action: () => Promise<{ ok: boolean }>) => {
    await seConnecter(await administrateur());
    await expect(action()).resolves.toEqual({ ok: true });
  };

  it.each<[string, (compte: Compte) => Promise<void>]>([
    [
      "la désactivation du compte",
      ({ id }) => autreAdministrateur(() => actionsComptes.desactiverCompte(id)),
    ],
    [
      "sa désactivation puis sa réactivation",
      ({ id }) =>
        autreAdministrateur(async () => {
          await actionsComptes.desactiverCompte(id);
          return actionsComptes.reactiverCompte(id);
        }),
    ],
    [
      "la réinitialisation du mot de passe",
      ({ id }) => autreAdministrateur(() => actionsComptes.reinitialiserMotDePasse(id, NOUVEAU)),
    ],
    [
      "le changement du mot de passe",
      async () => {
        const saisie = { ancienMotDePasse: MOT_DE_PASSE_TEST, nouveauMotDePasse: NOUVEAU };
        await expect(actionsComptes.changerMonMotDePasse(saisie)).resolves.toEqual({ ok: true });
        // La session en cours, elle, est rouverte avec un nouveau jeton.
        await expect(compteConnecte()).resolves.not.toBeNull();
      },
    ],
  ])("est refusé partout après %s", async (_cas, agir) => {
    const { compte, jeton, documentId } = await preparer();
    const autre = await ouvrir(compte);
    await rejouer(jeton);
    await agir(compte);
    // Toutes les sessions du compte tombent, sans passer par la liste des révocations.
    for (const copie of [jeton, autre]) {
      await rejouer(copie);
      await attendreRefusPartout(documentId);
    }
    expect(await revoquees()).toEqual([]);
  });

  it("est refusé après la déconnexion qui suit un changement de mot de passe", async () => {
    await seConnecter(await administrateur());
    const saisie = { ancienMotDePasse: MOT_DE_PASSE_TEST, nouveauMotDePasse: NOUVEAU };
    await expect(actionsComptes.changerMonMotDePasse(saisie)).resolves.toEqual({ ok: true });
    const rouverte = await jetonCourant();
    await deconnecterComite();
    await rejouer(rouverte);
    await expect(compteConnecte()).resolves.toBeNull();
  });
});

describe("portée de la déconnexion", () => {
  it("ne ferme que la session en cours", async () => {
    const compte = await administrateur();
    const ailleurs = await ouvrir(compte);
    const collegue = await ouvrir(await membre("transport"));
    const ici = await ouvrir(compte);
    await deconnecterComite();

    expect(await revoquees()).toEqual([identifiant(ici)]);
    const attendus = [
      [ici, false],
      [ailleurs, true],
      [collegue, true],
    ] as const;
    for (const [jeton, ouverte] of attendus) {
      await rejouer(jeton);
      expect((await compteConnecte()) !== null).toBe(ouverte);
    }
  });

  it("permet de se reconnecter aussitôt sur le même appareil", async () => {
    const { id, email } = await administrateur();
    const jeton = await ouvrir({ id });
    await deconnecterComite();
    await expect(connecterComite({ email, motDePasse: MOT_DE_PASSE_TEST })).resolves.toEqual({
      ok: true,
    });
    expect(identifiant(await jetonCourant())).not.toBe(identifiant(jeton));
    await expect(compteConnecte()).resolves.toMatchObject({ acteur: id });
  });

  it("vaut aussi avec le nom de cookie de production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const jeton = await ouvrir(await administrateur());
    expect(nomCookie("session")).toMatch(/^__Host-/);
    await deconnecterComite();
    await rejouer(jeton);
    await expect(compteConnecte()).resolves.toBeNull();
  });
});

describe("enregistrement", () => {
  it("ne garde que l'identifiant du jeton, au moins jusqu'à son expiration", async () => {
    const jeton = await ouvrir(await administrateur());
    avancer(60_000);
    await deconnecterComite();
    const lignes = await db.sessionRevoquee.findMany();
    expect(lignes).toHaveLength(1);
    expect(lignes[0].id).toBe(identifiant(jeton));
    expect(JSON.stringify(lignes)).not.toContain(jeton.split(".")[4]);
    const expiration = Number(jeton.split(".")[0]);
    expect(lignes[0].expireLe.getTime()).toBeGreaterThanOrEqual(expiration);
    expect(lignes[0].expireLe.getTime()).toBeLessThanOrEqual(Date.now() + DUREES_MS.session);
  });

  it("supporte une double déconnexion, à la suite", async () => {
    const jeton = await ouvrir(await administrateur());
    for (let i = 0; i < 2; i++) {
      await rejouer(jeton);
      await expect(deconnecterComite()).resolves.toEqual({ ok: true });
    }
    await expect(deconnecterComite()).resolves.toEqual({ ok: true });
    expect(await revoquees()).toEqual([identifiant(jeton)]);
    // La seconde ne connaît plus de session : elle n'a rien à journaliser.
    expect(await deconnexions()).toBe(1);
    expect(erreurConsole).not.toHaveBeenCalled();
  });

  it("supporte des déconnexions simultanées", async () => {
    const jeton = await ouvrir(await administrateur());
    const enregistrer = vi.spyOn(db.sessionRevoquee, "upsert");
    await Promise.all(Array.from({ length: 8 }, () => fermerSession()));
    // Chaque appel a lu le cookie avant que le premier ne l'efface.
    expect(enregistrer).toHaveBeenCalledTimes(8);
    expect(await revoquees()).toEqual([identifiant(jeton)]);
    expect(erreurConsole).not.toHaveBeenCalled();
  });

  it("n'écrit rien pour un jeton absent, falsifié, expiré ou d'un autre usage", async () => {
    await expect(deconnecterComite()).resolves.toEqual({ ok: true });
    const compte = await administrateur();
    const jeton = await ouvrir(compte);
    const appareil = (await enTetesSimules.cookies()).get(nomCookie("appareil"))!.value;
    const [expiration, , ...suite] = jeton.split(".");
    const invente = [expiration, randomBytes(16).toString("base64url"), ...suite].join(".");
    for (const faux of [invente, appareil, "x"]) {
      await rejouer(faux);
      await expect(deconnecterComite()).resolves.toEqual({ ok: true });
    }
    avancer(DUREES_MS.session + 1000);
    await rejouer(jeton);
    await expect(deconnecterComite()).resolves.toEqual({ ok: true });
    expect(await revoquees()).toEqual([]);
  });

  it("purge les lignes expirées, et elles seules, à la déconnexion", async () => {
    const compte = await administrateur();
    await ouvrir(compte);
    await deconnecterComite();
    avancer(DUREES_MS.session / 2);
    const recente = await ouvrir(compte);
    await deconnecterComite();
    expect(await revoquees()).toHaveLength(2);

    avancer(DUREES_MS.session / 2 + 1000);
    const derniere = await ouvrir(compte);
    await deconnecterComite();
    expect(await revoquees()).toEqual([identifiant(recente), identifiant(derniere)].sort());
    await rejouer(recente);
    await expect(compteConnecte()).resolves.toBeNull();
  });

  it("révoque même si la purge échoue", async () => {
    const jeton = await ouvrir(await administrateur());
    vi.spyOn(db.sessionRevoquee, "deleteMany").mockRejectedValue(new Error("panne"));
    await expect(deconnecterComite()).resolves.toEqual({ ok: true });
    expect(erreurConsole).not.toHaveBeenCalled();
    await rejouer(jeton);
    await expect(compteConnecte()).resolves.toBeNull();
  });
});

describe("base indisponible", () => {
  it("n'accorde rien si la liste des révocations est illisible", async () => {
    await ouvrir(await administrateur());
    vi.spyOn(db.sessionRevoquee, "findUnique").mockRejectedValue(new Error("panne"));
    await expect(compteConnecte()).rejects.toThrow("panne");
    await expect(requireAdmin()).rejects.toThrow("panne");
    await expect(actionsComptes.listerComptes()).resolves.toMatchObject({ ok: false });
  });

  it("efface le cookie et le signale si la révocation n'est pas enregistrée", async () => {
    const compte = await administrateur();
    const jeton = await ouvrir(compte);
    vi.spyOn(db.sessionRevoquee, "upsert").mockRejectedValue(
      new Error(`panne ${identifiant(jeton)}`),
    );
    await expect(deconnecterComite()).resolves.toEqual({ ok: true });
    await expect(jetonCourant()).rejects.toThrow("Aucune session ouverte.");
    expect(erreurConsole).toHaveBeenCalledExactlyOnceWith(
      "Session du comité fermée sans être révoquée : Error",
    );

    // Limite connue : la copie reste valable. Réinitialiser le mot de passe la coupe.
    await rejouer(jeton);
    await expect(compteConnecte()).resolves.toMatchObject({ acteur: compte.id });
    await seConnecter(await administrateur());
    await actionsComptes.reinitialiserMotDePasse(compte.id, NOUVEAU);
    await rejouer(jeton);
    await expect(compteConnecte()).resolves.toBeNull();
  });
});

// --- Balayage de toutes les voies d'accès ---

async function fichiers(dossier: string): Promise<string[]> {
  const entrees = await readdir(join(RACINE, dossier), { recursive: true, withFileTypes: true });
  return entrees
    .filter((entree) => entree.isFile() && /\.tsx?$/.test(entree.name))
    .map((entree) => join(entree.parentPath, entree.name))
    .sort();
}
const court = (chemin: string) => relative(RACINE, chemin).split(sep).join("/");

/** Fichiers d'actions ouverts sans session : parcours public, connexion, désabonnement. */
const ACTIONS_PUBLIQUES = [
  "src/server/actions/club.ts",
  "src/server/actions/inscription.ts",
  "src/server/actions/messages.ts",
  "src/server/actions/paiement.ts",
  "src/server/actions/session.ts",
  "src/server/communication/actions/desabonnement.ts",
];
/** Routes qui ne dépendent d'aucune session : fichiers du site public, ou appel à secret. */
const ROUTES_PUBLIQUES = [
  "src/app/api/communication/file/route.ts",
  "src/app/api/communication/whatsapp/route.ts",
  "src/app/api/paiement/notification/route.ts",
  "src/app/api/planificateur/route.ts",
  "src/app/api/profils/photo/[id]/route.ts",
  "src/app/api/projet/rappels/route.ts",
  "src/app/api/sponsors/logo/[id]/route.ts",
  "src/app/api/sponsors/rappels/route.ts",
];

type Fonction = (...entrees: unknown[]) => Promise<unknown>;
type Gestionnaire = (
  request: Request,
  contexte: { params: Promise<Record<string, string>> },
) => Promise<Response>;

/** Refus faute de session : 401, ou renvoi vers la connexion pour un formulaire natif. */
const sansSession = (reponse: Response) =>
  reponse.status === 401 ||
  reponse.headers.get("location")?.endsWith("/admin/connexion?motif=expiree") === true;

describe("balayage", () => {
  /** Session valable, puis le même jeton après déconnexion. */
  async function comparer<T>(appels: { nom: string; appeler: () => Promise<T> }[]) {
    const jeton = await ouvrir(await administrateur());
    const issue = (appeler: () => Promise<T>) =>
      appeler().catch((erreur: unknown) => ({ levee: String(erreur) }));
    const avant: Record<string, T | { levee: string }> = {};
    for (const { nom, appeler } of appels) {
      await rejouer(jeton);
      avant[nom] = await issue(appeler);
    }
    await rejouer(jeton);
    await deconnecterComite();
    const apres: Record<string, T | { levee: string }> = {};
    for (const { nom, appeler } of appels) {
      await rejouer(jeton);
      apres[nom] = await issue(appeler);
    }
    return { avant, apres };
  }

  it("toutes les actions du comité refusent le jeton révoqué", async () => {
    const appels: { nom: string; appeler: Fonction }[] = [];
    const publiques: string[] = [];
    for (const chemin of await fichiers("src/server")) {
      if (!/^["']use server["'];/m.test(await readFile(chemin, "utf8"))) continue;
      if (ACTIONS_PUBLIQUES.includes(court(chemin))) {
        publiques.push(court(chemin));
        continue;
      }
      const exports: Record<string, unknown> = await import(/* @vite-ignore */ chemin);
      for (const [nom, valeur] of Object.entries(exports)) {
        appels.push({ nom: `${court(chemin)} › ${nom}`, appeler: () => (valeur as Fonction)() });
      }
    }
    expect(publiques).toEqual(ACTIONS_PUBLIQUES);
    expect(appels.length).toBeGreaterThan(50);

    const { avant, apres } = await comparer(appels);
    // Témoin : le refus vient bien de la révocation.
    for (const [nom, resultat] of Object.entries(avant)) expect(resultat, nom).not.toEqual(REFUS);
    expect(apres).toEqual(Object.fromEntries(appels.map(({ nom }) => [nom, REFUS])));
  }, 60_000);

  it("toutes les routes du comité refusent le jeton révoqué", async () => {
    const appels: { nom: string; appeler: () => Promise<Response> }[] = [];
    const publiques: string[] = [];
    for (const chemin of await fichiers("src/app")) {
      if (!/[\\/]route\.tsx?$/.test(chemin)) continue;
      if (ROUTES_PUBLIQUES.includes(court(chemin))) {
        publiques.push(court(chemin));
        continue;
      }
      const exports: Record<string, unknown> = await import(/* @vite-ignore */ chemin);
      const url = court(chemin).replace(/^src\/app|\/route\.tsx?$/g, "");
      for (const methode of ["GET", "POST", "PUT", "PATCH", "DELETE"]) {
        if (typeof exports[methode] !== "function") continue;
        const route = exports[methode] as Gestionnaire;
        const appeler = () => {
          const corps = new FormData();
          corps.set("fichier", new File(["texte fictif"], "fictif.txt", { type: "text/plain" }));
          const request = new Request(`http://localhost${url.replace("[id]", "inconnu")}`, {
            method: methode,
            body: methode === "GET" ? undefined : corps,
            headers: { origin: "http://localhost", host: "localhost" },
          });
          return route(request, { params: Promise.resolve({ id: "inconnu" }) });
        };
        appels.push({ nom: `${methode} ${url}`, appeler });
      }
    }
    expect(publiques).toEqual(ROUTES_PUBLIQUES);
    expect(appels.length).toBeGreaterThan(15);

    const { avant, apres } = await comparer(appels);
    const refusees = (issues: typeof avant) =>
      Object.entries(issues)
        .filter(([, issue]) => issue instanceof Response && sansSession(issue))
        .map(([nom]) => nom);
    expect(refusees(avant)).toEqual([]);
    expect(refusees(apres)).toEqual(appels.map(({ nom }) => nom));
  }, 60_000);

  it("toutes les pages de l'espace passent par la garde", async () => {
    const pages = (await fichiers("src/app/admin/(espace)")).filter((chemin) =>
      /[\\/]page\.tsx$/.test(chemin),
    );
    expect(pages.length).toBeGreaterThan(20);
    const lire = (chemin: string) => {
      const complet = join(RACINE, chemin);
      return existsSync(complet) && statSync(complet).isFile()
        ? readFileSync(complet, "utf8")
        : undefined;
    };
    expect(pages.map(court).filter((page) => !passeParLaGarde(page, lire))).toEqual([]);
  }, 120_000);

  describe("analyse de la garde des pages, sur du texte fabriqué", () => {
    const page = "src/app/admin/(espace)/essai/page.tsx";
    const acces = `
      import { exigerCompte } from "@/components/admin/garde";
      export async function gardee() { return await exigerCompte(); }
      export const flechee = async () => exigerCompte();
      export default async function () { await exigerCompte(); }
      export async function ouverte() { return "exigerCompte()"; /* exigerCompte() */ }
      export async function ailleurs() { await exigerCompte(); }
    `;
    const passe = (source: string) => {
      const fichiersFabriques: Record<string, string> = {
        [page]: source,
        "src/components/essai/acces.tsx": acces,
        "src/components/essai/index.ts": `export { gardee as relayee, ouverte } from "./acces";`,
      };
      return passeParLaGarde(page, (chemin) => fichiersFabriques[chemin]);
    };
    const importer = (noms: string, module = "@/components/essai/acces") =>
      `import ${noms} from "${module}";\n`;
    const corps = (appel: string) => `export default async function Page() { await ${appel}; }`;

    it.each([
      ["garde directe", importer("{ exigerCompte }") + corps("exigerCompte()")],
      ["garde déléguée", importer("{ gardee }") + corps("gardee()")],
      ["fonction fléchée", importer("{ flechee }") + corps("flechee()")],
      ["import par défaut", importer("acces") + corps("acces()")],
      ["import renommé", importer("{ gardee as g }") + corps("g()")],
      ["espace de noms", importer("* as a") + corps("a.gardee()")],
      [
        "chemin relatif et réexport",
        importer("{ relayee }", "../../../../components/essai") + corps("relayee()"),
      ],
    ])("accepte : %s", (_, source) => {
      expect(passe(source)).toBe(true);
    });

    it.each([
      ["garde absente", corps("Promise.resolve()")],
      ["commentaire et chaîne", `// exigerCompte()\n` + corps(`Promise.resolve("exigerCompte()")`)],
      [
        "fonction importée sans garde, voisine d’une fonction gardée",
        importer("{ ouverte }") + corps("ouverte()"),
      ],
      ["réexport sans garde", importer("{ ouverte }", "@/components/essai") + corps("ouverte()")],
      ["fonction gardée importée mais non appelée", importer("{ gardee }") + corps("x()")],
      ["module introuvable", importer("{ gardee }", "@/components/rien") + corps("gardee()")],
    ])("refuse : %s", (_, source) => {
      expect(passe(source)).toBe(false);
    });
  });

  it("aucun autre code ne lit la session : la garde est le seul passage", async () => {
    const motifs = [
      "porteurDeSession(",
      "verifierJeton(",
      'nomCookie("session")',
      "comite_session",
    ];
    const lecteurs: Record<string, string[]> = {};
    const chemins = (await fichiers("src")).filter(
      (chemin) => !court(chemin).startsWith("src/generated/"),
    );
    const paquet = 64;
    for (let debut = 0; debut < chemins.length; debut += paquet) {
      const lot = chemins.slice(debut, debut + paquet);
      const codes = await Promise.all(lot.map((chemin) => readFile(chemin, "utf8")));
      lot.forEach((chemin, rang) => {
        for (const motif of motifs) {
          if (codes[rang].includes(motif)) (lecteurs[motif] ??= []).push(court(chemin));
        }
      });
    }
    expect(lecteurs).toEqual({
      "porteurDeSession(": ["src/server/auth/garde.ts", "src/server/auth/session.ts"],
      "verifierJeton(": ["src/server/auth/jetons.ts", "src/server/auth/session.ts"],
      // La garde des pages ne regarde que la PRÉSENCE du cookie, pour choisir le message.
      'nomCookie("session")': ["src/components/admin/garde.ts", "src/server/auth/session.ts"],
    });
  }, 120_000);
});
