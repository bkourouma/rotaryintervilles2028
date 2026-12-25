import { compteComite, MOT_DE_PASSE_TEST, viderBase } from "./helpers/base";

import { spawn } from "node:child_process";
import { PassThrough } from "node:stream";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it } from "vitest";

import { verifierMotDePasse } from "@/server/auth/motDePasse";
import { db } from "@/server/db";
import { lireMotDePasse } from "@/server/scripts/saisie";

const racine = fileURLToPath(new URL("../..", import.meta.url));

/** Lance le vrai script, comme `npm run comite:creer-compte`, sur la base de test. */
function lancer(args: string[], entree: string, env: Record<string, string> = {}) {
  return new Promise<{ code: number | null; sortie: string }>((resoudre, rejeter) => {
    const processus = spawn(
      process.execPath,
      ["node_modules/tsx/dist/cli.mjs", "src/server/scripts/creer-compte.ts", ...args],
      { cwd: racine, env: { ...process.env, ...env } },
    );
    let sortie = "";
    processus.stdout.on("data", (morceau) => (sortie += morceau));
    processus.stderr.on("data", (morceau) => (sortie += morceau));
    processus.on("error", rejeter);
    processus.on("close", (code) => resoudre({ code, sortie }));
    // Le script peut se terminer sans avoir lu son entrée.
    processus.stdin.on("error", () => {});
    processus.stdin.end(entree);
  });
}

beforeEach(viderBase);

describe("npm run comite:creer-compte", { timeout: 30_000 }, () => {
  it("crée un administrateur puis des membres, sans afficher le mot de passe", async () => {
    const premier = await lancer(
      ["Premier@Example.test", "Compte Fictif Un"],
      `${MOT_DE_PASSE_TEST}\r\n`,
    );
    expect(premier).toEqual({ code: 0, sortie: expect.stringContaining("rôle Administrateur") });
    const second = await lancer(["second@example.test", "Compte Fictif Deux"], MOT_DE_PASSE_TEST);
    expect(second).toEqual({ code: 0, sortie: expect.stringContaining("rôle Membre") });
    expect(premier.sortie + second.sortie).not.toContain(MOT_DE_PASSE_TEST);

    const compte = await db.compteComite.findUniqueOrThrow({
      where: { email: "premier@example.test" },
    });
    expect(compte).toMatchObject({ nom: "Compte Fictif Un", role: "ADMINISTRATEUR", actif: true });
    await expect(verifierMotDePasse(MOT_DE_PASSE_TEST, compte)).resolves.toBe(true);
    const traces = await db.journalAudit.findMany();
    expect(traces).toHaveLength(2);
    expect(JSON.stringify(traces)).not.toContain(MOT_DE_PASSE_TEST);
  });

  it("accorde le rôle demandé", async () => {
    await compteComite({ role: "ADMINISTRATEUR" });
    const { code } = await lancer(
      ["admin@example.test", "Compte Fictif", "administrateur"],
      MOT_DE_PASSE_TEST,
    );
    expect(code).toBe(0);
    expect(await db.compteComite.count({ where: { role: "ADMINISTRATEUR" } })).toBe(2);
  });

  it.each([
    ["sans nom", ["x@example.test"], MOT_DE_PASSE_TEST, /Usage/],
    ["adresse invalide", ["x", "Compte Fictif"], MOT_DE_PASSE_TEST, /email : /],
    ["mot de passe trop court", ["x@example.test", "Compte Fictif"], "court", /12 caractères/],
    ["tube vide", ["x@example.test", "Compte Fictif"], "", /obligatoire/],
    ["plusieurs lignes", ["x@example.test", "Compte Fictif"], "a\nb\n", /une seule ligne/],
    ["adresse déjà utilisée", ["membre@example.test", "Compte Fictif"], MOT_DE_PASSE_TEST, /déjà/],
  ])("refuse : %s", async (_cas, args, entree, attendu) => {
    await compteComite();
    const { code, sortie } = await lancer(args, entree);
    expect(code).toBe(1);
    expect(sortie).toMatch(attendu);
    expect(await db.compteComite.count()).toBe(1);
  });

  it("refuse un mot de passe en argument sans le répéter", async () => {
    for (const args of [[MOT_DE_PASSE_TEST], [`--mot-de-passe=${MOT_DE_PASSE_TEST}`]]) {
      const { code, sortie } = await lancer(["x@example.test", "Compte Fictif", ...args], "");
      expect(code).toBe(1);
      expect(sortie).toContain("Usage");
      expect(sortie).not.toContain(MOT_DE_PASSE_TEST);
    }
  });

  it("refuse de choisir une base à la place de l'opérateur", async () => {
    const { code, sortie } = await lancer(
      ["x@example.test", "Compte Fictif"],
      MOT_DE_PASSE_TEST,
      { DATABASE_URL: "" },
    );
    expect(code).toBe(1);
    expect(sortie).toContain("DATABASE_URL");
  });
});

describe("saisie au terminal", () => {
  /** Tape chaque réponse quand l'invite correspondante s'affiche. */
  async function taper(...reponses: string[]) {
    const entree = Object.assign(new PassThrough(), { isTTY: true });
    const sortie = new PassThrough();
    let ecran = "";
    sortie.on("data", (morceau: Buffer) => {
      ecran += morceau.toString();
      if (morceau.toString().endsWith(" : ")) {
        setImmediate(() => entree.write(reponses.shift() ?? ""));
      }
    });
    const lu = await lireMotDePasse(entree, sortie).catch((erreur: Error) => erreur.message);
    return { lu, ecran };
  }

  it("demande une confirmation et n'affiche rien de la saisie", async () => {
    const { lu, ecran } = await taper(`${MOT_DE_PASSE_TEST}\r`, `${MOT_DE_PASSE_TEST}\r`);
    expect(lu).toBe(MOT_DE_PASSE_TEST);
    expect(ecran).toContain("Confirmez");
    expect(ecran).not.toContain(MOT_DE_PASSE_TEST.slice(0, 5));
  });

  it("refuse deux saisies différentes", async () => {
    const { lu } = await taper(`${MOT_DE_PASSE_TEST}\r`, "autre\r");
    expect(lu).toMatch(/diffèrent/);
  });

  it("s'arrête sur Ctrl+C", async () => {
    expect((await taper("debut\u0003")).lu).toMatch(/interrompue/);
    expect((await taper(`${MOT_DE_PASSE_TEST}\r`, "\u0003")).lu).toMatch(/interrompue/);
  });
});
