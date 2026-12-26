import { compteComite, MOT_DE_PASSE_TEST, viderBase } from "./helpers/base";

import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { connecterComite, deconnecterComite } from "@/server/actions/session";
import {
  adresseClient,
  MAX_GLOBAL,
  MAX_PAR_CLIENT,
  MAX_PAR_COMPTE,
} from "@/server/auth/appelant";
import {
  estAdminConnecte,
  requireAdmin,
  requireAdministrateur,
  RESERVE_ADMINISTRATEUR,
} from "@/server/auth/garde";
import { DUREES_MS } from "@/server/auth/jetons";
import * as motsDePasse from "@/server/auth/motDePasse";
import { FENETRE_MS } from "@/server/auth/tentatives";
import { db } from "@/server/db";
import { AccesRefuseError } from "@/server/erreurs";

interface CookiePose {
  name: string;
  value: string;
  options: Record<string, unknown>;
}

const navigateur = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  poses: [] as unknown[],
  adresse: null as string | null,
  // Adresses des prochaines requêtes, une chacune ; ensuite `adresse` s'applique.
  file: [] as string[],
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = navigateur.cookies.get(name);
      return value === undefined ? undefined : { name, value };
    },
    set: (name: string, value: string, options: { maxAge?: number }) => {
      navigateur.poses.push({ name, value, options });
      if (options.maxAge === 0) navigateur.cookies.delete(name);
      else navigateur.cookies.set(name, value);
    },
  }),
  headers: async () => {
    const adresse = navigateur.file.shift() ?? navigateur.adresse;
    return new Headers(adresse ? { "x-forwarded-for": adresse } : {});
  },
}));

const SESSION = "comite_session";
const APPAREIL = "comite_appareil";
const EMAIL = "membre@example.test";
const MAUVAIS = "mauvais-mot-de-passe";
const INCORRECT = "Adresse e-mail ou mot de passe incorrect.";
const TROP = /^Trop de tentatives/;

const poses = () => navigateur.poses as CookiePose[];
const connecter = (motDePasse: unknown = MOT_DE_PASSE_TEST, email: unknown = EMAIL) =>
  connecterComite({ email, motDePasse });
const actions = async () =>
  (await db.journalAudit.findMany({ orderBy: { createdAt: "asc" } })).map(
    ({ action }) => action,
  );

async function message(resultat: ReturnType<typeof connecterComite>) {
  const recu = await resultat;
  return recu.ok ? "ok" : recu.erreurs._global?.[0];
}

let compte: Awaited<ReturnType<typeof compteComite>>;
let erreurConsole: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  await viderBase();
  compte = await compteComite();
  navigateur.cookies.clear();
  navigateur.poses.length = 0;
  navigateur.file.length = 0;
  navigateur.adresse = "203.0.113.10";
  vi.stubEnv("SESSION_SECRET", randomBytes(32).toString("hex"));
  erreurConsole = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function avancer(ms: number) {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + ms });
}

describe("connexion", { timeout: 20_000 }, () => {
  it("ouvre une session avec le bon mot de passe", async () => {
    await expect(estAdminConnecte()).resolves.toBe(false);
    await expect(connecter()).resolves.toEqual({ ok: true });
    await expect(estAdminConnecte()).resolves.toBe(true);
    await expect(requireAdmin()).resolves.toEqual({
      acteur: compte.id,
      role: "MEMBRE",
      nom: "Compte Fictif",
    });
    expect(await db.journalAudit.findMany()).toMatchObject([
      { action: "connexion.reussie", acteur: compte.id },
    ]);
    const { derniereConnexionLe } = await db.compteComite.findUniqueOrThrow({
      where: { id: compte.id },
    });
    expect(derniereConnexionLe).toBeInstanceOf(Date);
    expect(await db.tentativeConnexion.count()).toBe(0);
  });

  it("normalise l'adresse e-mail", async () => {
    await expect(connecter(MOT_DE_PASSE_TEST, "  Membre@EXAMPLE.test ")).resolves.toEqual({
      ok: true,
    });
  });

  it("accepte les accents quelle que soit leur composition", async () => {
    await expect(connecter(MOT_DE_PASSE_TEST.normalize("NFD"))).resolves.toEqual({ ok: true });
  });

  it.each([MAUVAIS, "x", MOT_DE_PASSE_TEST.slice(0, -1), `${MOT_DE_PASSE_TEST} `])(
    "refuse un mauvais mot de passe (cas %#)",
    async (saisie) => {
      expect(await message(connecter(saisie))).toBe(INCORRECT);
      expect(poses()).toEqual([]);
      await expect(estAdminConnecte()).resolves.toBe(false);
      expect(await actions()).toEqual(["connexion.echouee"]);
    },
  );

  it.each([
    undefined,
    null,
    "texte",
    {},
    { email: EMAIL },
    { motDePasse: MAUVAIS },
    { email: EMAIL, motDePasse: "" },
    { email: EMAIL, motDePasse: 12 },
    { email: { contains: "" }, motDePasse: MAUVAIS },
    { email: "pas-une-adresse", motDePasse: MAUVAIS },
  ])(
    "refuse une entrée invalide sans compter de tentative (cas %#)",
    async (entree) => {
      await expect(connecterComite(entree)).resolves.toMatchObject({ ok: false });
      expect(await db.tentativeConnexion.count()).toBe(0);
    },
  );

  it("ne distingue ni compte inconnu ni compte désactivé d'un mauvais mot de passe", async () => {
    await compteComite({ email: "inactif@example.test", actif: false });
    const verifier = vi.spyOn(motsDePasse, "verifierMotDePasse");
    const reponses = [
      await connecter(MAUVAIS),
      await connecter(MOT_DE_PASSE_TEST, "inconnu@example.test"),
      await connecter(MAUVAIS, "inactif@example.test"),
      await connecter(MOT_DE_PASSE_TEST, "inactif@example.test"),
    ];
    for (const reponse of reponses) {
      expect(reponse).toEqual({ ok: false, erreurs: { _global: [INCORRECT] } });
    }
    // Le calcul coûteux est fait à chaque fois, compte ou non.
    expect(verifier).toHaveBeenCalledTimes(4);
    expect(poses()).toEqual([]);
    expect(await actions()).toEqual(Array(4).fill("connexion.echouee"));
  });

  it("n'ouvre rien si le compte est désactivé pendant la vérification", async () => {
    const { verifierMotDePasse } = motsDePasse;
    vi.spyOn(motsDePasse, "verifierMotDePasse").mockImplementationOnce(async (...args) => {
      const exact = await verifierMotDePasse(...args);
      await db.compteComite.update({
        where: { id: compte.id },
        data: { actif: false, versionSession: { increment: 1 } },
      });
      return exact;
    });
    await connecter();
    await expect(estAdminConnecte()).resolves.toBe(false);
  });

  it("n'écrit ni mot de passe ni adresse en clair dans le journal ou la console", async () => {
    for (let i = 0; i <= MAX_PAR_CLIENT; i++) await connecter(MAUVAIS);
    navigateur.adresse = "203.0.113.11";
    await connecter(MAUVAIS, "inconnu@example.test");
    await connecter();
    const traces = JSON.stringify([
      await db.journalAudit.findMany(),
      await db.tentativeConnexion.findMany(),
      erreurConsole.mock.calls,
    ]);
    expect(traces).toContain("connexion.echouee");
    for (const secret of [MAUVAIS, MOT_DE_PASSE_TEST, "203.0.113", EMAIL, "inconnu@"]) {
      expect(traces).not.toContain(secret);
    }
  });

  it("refuse proprement si la base est indisponible", async () => {
    vi.spyOn(db, "$transaction").mockRejectedValue(new Error("panne"));
    expect(await message(connecter())).toMatch(/momentanément indisponible/);
    expect(poses()).toEqual([]);
  });
});

describe("configuration", { timeout: 20_000 }, () => {
  it.each([
    ["SESSION_SECRET", undefined],
    ["SESSION_SECRET", ""],
    ["SESSION_SECRET", "x".repeat(31)],
    ["SESSION_SECRET", " ".repeat(40)],
  ])("refuse toute connexion et toute session si %s vaut %j", async (nom, valeur) => {
    await connecter();
    await expect(estAdminConnecte()).resolves.toBe(true);
    navigateur.poses.length = 0;

    vi.stubEnv(nom, valeur);
    await expect(estAdminConnecte()).resolves.toBe(false);
    for (const saisie of [MOT_DE_PASSE_TEST, valeur || "x"]) {
      expect(await message(connecter(saisie))).toMatch(/momentanément indisponible/);
    }
    expect(poses()).toEqual([]);
    expect(await actions()).toEqual(["connexion.reussie", "connexion.indisponible"]);
    expect(erreurConsole).toHaveBeenCalledOnce();
    await expect(deconnecterComite()).resolves.toEqual({ ok: true });
  });
});

describe("cookie de session", { timeout: 20_000 }, () => {
  it("est HttpOnly, strict, limité dans le temps et utilisable en http local", async () => {
    await connecter();
    expect(poses().map(({ name }) => name)).toEqual([SESSION, APPAREIL]);
    expect(poses()[0].options).toEqual({
      httpOnly: true,
      sameSite: "strict",
      secure: false,
      path: "/",
      maxAge: DUREES_MS.session / 1000,
    });
  });

  it("est Secure et préfixé en production, y compris à l'effacement", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await connecter();
    await deconnecterComite();
    const session = poses().filter(({ name }) => name === `__Host-${SESSION}`);
    expect(session.map(({ options }) => options)).toEqual([
      expect.objectContaining({ secure: true, path: "/" }),
      expect.objectContaining({ secure: true, path: "/", maxAge: 0 }),
    ]);
    expect(poses().every(({ options }) => options.secure === true)).toBe(true);
  });

  it("est refusé s'il est falsifié", async () => {
    await connecter();
    const jeton = navigateur.cookies.get(SESSION)!;
    const [expiration, id, porteur, version, signature] = jeton.split(".");
    expect(porteur).toBe(compte.id);
    const autreCompte = await compteComite({
      email: "admin@example.test",
      role: "ADMINISTRATEUR",
    });
    const autre = (c: string) => (c === "A" ? "B" : "A");
    const falsifies = [
      "",
      "true",
      `${expiration}.${id}.${porteur}.${version}.`,
      `${expiration}.${id}.${porteur}.${version}`,
      `${Number(expiration) + 1}.${id}.${porteur}.${version}.${signature}`,
      `${expiration}.${autre(id[0])}${id.slice(1)}.${porteur}.${version}.${signature}`,
      `${expiration}.${id}.${autreCompte.id}.${version}.${signature}`,
      `${expiration}.${id}.${porteur}.${Number(version) + 1}.${signature}`,
      `${expiration}.${id}.${porteur}.${version}.${autre(signature[0])}${signature.slice(1)}`,
      `${jeton}A`,
      // Un appareil connu n'est pas une session.
      navigateur.cookies.get(APPAREIL)!,
    ];
    for (const falsifie of falsifies) {
      navigateur.cookies.set(SESSION, falsifie);
      await expect(estAdminConnecte()).resolves.toBe(false);
      await expect(requireAdmin()).rejects.toBeInstanceOf(AccesRefuseError);
    }
    navigateur.cookies.set(SESSION, jeton);
    await expect(estAdminConnecte()).resolves.toBe(true);
  });

  it("expire côté serveur même si le navigateur le conserve", async () => {
    await connecter();
    avancer(DUREES_MS.session - 60_000);
    await expect(estAdminConnecte()).resolves.toBe(true);
    avancer(61_000);
    expect(navigateur.cookies.has(SESSION)).toBe(true);
    await expect(estAdminConnecte()).resolves.toBe(false);
    await expect(requireAdmin()).rejects.toBeInstanceOf(AccesRefuseError);
  });

  it("est révoqué quand SESSION_SECRET change", async () => {
    await connecter();
    vi.stubEnv("SESSION_SECRET", randomBytes(32).toString("hex"));
    await expect(estAdminConnecte()).resolves.toBe(false);
  });

  it.each([
    ["le compte est désactivé", { actif: false }],
    ["les accès du compte sont révoqués", { versionSession: { increment: 1 } }],
  ])("est refusé dès que %s", async (_cas, data) => {
    await connecter();
    await db.compteComite.update({ where: { id: compte.id }, data });
    await expect(estAdminConnecte()).resolves.toBe(false);
    await expect(requireAdmin()).rejects.toBeInstanceOf(AccesRefuseError);
  });

  it("n'accorde rien si la base est indisponible", async () => {
    await connecter();
    vi.spyOn(db.compteComite, "findUnique").mockRejectedValue(new Error("panne"));
    await expect(requireAdmin()).rejects.toThrow("panne");
    // La déconnexion reste possible.
    await expect(deconnecterComite()).resolves.toEqual({ ok: true });
    expect(navigateur.cookies.has(SESSION)).toBe(false);
  });
});

describe("requireAdmin et déconnexion", () => {
  it("lève AccesRefuseError sans session", async () => {
    await expect(requireAdmin()).rejects.toBeInstanceOf(AccesRefuseError);
  });

  it("lit le rôle en base à chaque requête", async () => {
    await connecter();
    await expect(requireAdministrateur()).rejects.toThrow(RESERVE_ADMINISTRATEUR);
    await db.compteComite.update({
      where: { id: compte.id },
      data: { role: "ADMINISTRATEUR" },
    });
    await expect(requireAdministrateur()).resolves.toMatchObject({ role: "ADMINISTRATEUR" });
    navigateur.cookies.clear();
    await expect(requireAdministrateur()).rejects.toThrow("Accès refusé.");
  });

  it("ferme la session et le journalise", async () => {
    await connecter();
    await expect(deconnecterComite()).resolves.toEqual({ ok: true });
    expect(navigateur.cookies.has(SESSION)).toBe(false);
    await expect(requireAdmin()).rejects.toBeInstanceOf(AccesRefuseError);
    expect(await actions()).toEqual(["connexion.reussie", "deconnexion"]);
  });

  it("ne journalise rien sans session", async () => {
    await expect(deconnecterComite()).resolves.toEqual({ ok: true });
    expect(await actions()).toEqual([]);
  });
});

describe("limitation des tentatives", { timeout: 20_000 }, () => {
  async function echouer(nombre: number) {
    for (let i = 0; i < nombre; i++) await connecter(MAUVAIS);
  }

  it("bloque le client, même avec le bon mot de passe, puis le libère", async () => {
    await echouer(MAX_PAR_CLIENT);
    expect(await message(connecter())).toMatch(TROP);
    expect(await message(connecter())).toMatch(TROP);
    expect(poses()).toEqual([]);
    // Le blocage n'est signalé qu'une fois.
    expect((await actions()).filter((a) => a === "connexion.bloquee")).toHaveLength(1);

    navigateur.adresse = "203.0.113.11";
    expect(await message(connecter(MAUVAIS))).toBe(INCORRECT);

    // Les essais refusés n'ont pas prolongé le blocage.
    navigateur.adresse = "203.0.113.10";
    avancer(FENETRE_MS + 1000);
    await expect(connecter()).resolves.toEqual({ ok: true });
  });

  it("résiste à une rafale parallèle", async () => {
    const rafale = (nombre: number) =>
      Promise.all(Array.from({ length: nombre }, () => message(connecter(MAUVAIS))));
    const messages = [...(await rafale(40)), ...(await rafale(MAX_PAR_CLIENT))];
    const evalues = messages.filter((m) => m === INCORRECT).length;
    expect(evalues).toBe(MAX_PAR_CLIENT);
    expect(messages.filter((m) => TROP.test(m ?? ""))).toHaveLength(
      messages.length - evalues,
    );
  }, 20_000);

  it("ignore les valeurs de x-forwarded-for ajoutées par le client", async () => {
    for (let i = 0; i < MAX_PAR_CLIENT; i++) {
      navigateur.adresse = `198.51.100.${i}, 203.0.113.10`;
      await connecter(MAUVAIS);
    }
    navigateur.adresse = "198.51.100.99, 203.0.113.10";
    expect(await message(connecter())).toMatch(TROP);
  });

  /** Remplit un quota partagé comme l'auraient fait d'autres clients. */
  async function remplir(cle: string, nombre: number) {
    await db.tentativeConnexion.createMany({
      data: Array.from({ length: nombre }, () => ({ cle })),
    });
  }

  /** Épuise le quota d'une adresse e-mail depuis des adresses IP différentes. */
  async function attaquer(email: string) {
    navigateur.file = ["198.51.100.1"];
    expect(await message(connecter(MAUVAIS, email))).toBe(INCORRECT);
    const { cle } = await db.tentativeConnexion.findFirstOrThrow({
      where: { cle: { startsWith: "comite:compte:" } },
      orderBy: { createdAt: "desc" },
    });
    await remplir(cle, MAX_PAR_COMPTE - 2);
    navigateur.file = ["198.51.100.2"];
    expect(await message(connecter(MAUVAIS, email))).toBe(INCORRECT);
  }

  it("limite les essais sur un compte venus d'adresses différentes, en parallèle", async () => {
    navigateur.file = Array.from({ length: 40 }, (_, i) => `198.51.100.${i + 1}`);
    const messages = await Promise.all(
      navigateur.file.map(() => message(connecter(MAUVAIS))),
    );
    const evalues = messages.filter((m) => m === INCORRECT).length;
    expect(evalues).toBe(MAX_PAR_COMPTE);
    expect(messages.filter((m) => TROP.test(m ?? ""))).toHaveLength(40 - evalues);
  });

  it.each([EMAIL, "inconnu@example.test"])(
    "bloque de la même façon l'adresse e-mail %s, sans gêner les autres",
    async (email) => {
      await attaquer(email);
      expect(await message(connecter(MOT_DE_PASSE_TEST, email.toUpperCase()))).toMatch(TROP);
      expect(await message(connecter(MAUVAIS, "autre@example.test"))).toBe(INCORRECT);
    },
  );

  it("empêche un seul client de bloquer un membre, même par une rafale", async () => {
    await echouer(MAX_PAR_CLIENT);
    navigateur.adresse = "203.0.113.11";
    navigateur.file = Array(60).fill("203.0.113.10");
    const rafale = navigateur.file.map(() => message(connecter(MAUVAIS)));
    await expect(connecter()).resolves.toEqual({ ok: true });
    for (const recu of await Promise.all(rafale)) expect(recu).toMatch(TROP);
  }, 20_000);

  it("laisse entrer l'appareil connu d'un membre visé par une attaque répartie", async () => {
    await connecter();
    await deconnecterComite();
    const appareil = navigateur.cookies.get(APPAREIL)!;
    navigateur.cookies.clear();
    await attaquer(EMAIL);
    expect(await message(connecter())).toMatch(TROP);

    navigateur.cookies.set(APPAREIL, appareil);
    await expect(connecter()).resolves.toEqual({ ok: true });
  });

  it("ne donne aucun avantage à un membre contre le compte d'un autre", async () => {
    await compteComite({ email: "autre@example.test" });
    // Chaque connexion réussie fournit un nouvel appareil connu de SON compte.
    for (let i = 0; i < MAX_PAR_CLIENT; i++) {
      await expect(connecter()).resolves.toEqual({ ok: true });
      expect(await message(connecter(MAUVAIS, "autre@example.test"))).toBe(INCORRECT);
    }
    await connecter();
    expect(await message(connecter(MAUVAIS, "autre@example.test"))).toMatch(TROP);
  }, 20_000);

  it("applique le plafond global si l'adresse et le compte changent à chaque essai", async () => {
    await remplir("comite:global", MAX_GLOBAL - 5);
    navigateur.file = Array.from({ length: 6 }, (_, i) => `198.51.100.${i + 1}`);
    for (let i = 0; i < 5; i++) {
      expect(await message(connecter(MAUVAIS, `essai${i}@example.test`))).toBe(INCORRECT);
    }
    expect(await message(connecter(MAUVAIS, "essai5@example.test"))).toMatch(TROP);
  }, 20_000);

  it("laisse entrer un appareil connu quand le plafond global est épuisé", async () => {
    await connecter();
    await deconnecterComite();
    const appareil = navigateur.cookies.get(APPAREIL)!;
    await remplir("comite:global", MAX_GLOBAL);

    navigateur.cookies.clear();
    expect(await message(connecter())).toMatch(TROP);
    navigateur.cookies.set(APPAREIL, `${appareil.slice(0, -1)}!`);
    expect(await message(connecter())).toMatch(TROP);

    navigateur.cookies.set(APPAREIL, appareil);
    await expect(connecter()).resolves.toEqual({ ok: true });
  });

  it("limite aussi un appareil connu", async () => {
    await connecter();
    await echouer(MAX_PAR_CLIENT);
    expect(await message(connecter())).toMatch(TROP);
  });
});

describe("adresseClient", () => {
  it.each([
    [null, null],
    ["", null],
    ["inconnu", null],
    ["203.0.113.10", "203.0.113.10"],
    ["1.1.1.1, 203.0.113.10", "203.0.113.10"],
    ["::ffff:203.0.113.10", "203.0.113.10"],
    // Proxy qui ne transmet pas l'adresse du visiteur.
    ["127.0.0.1", null],
    ["::1", null],
    ["::ffff:127.0.0.1", null],
    ["172.17.0.1", null],
    ["fe80::1%eth0", null],
    ["2001:db8:1:2::1", "2001:db8:1:2::/64"],
    ["2001:DB8:1:2:ffff:0:0:9", "2001:db8:1:2::/64"],
    ["2001:db8::1", "2001:db8:0:0::/64"],
  ])("%j donne %j", (transmise, attendue) => {
    expect(adresseClient(transmise)).toBe(attendue);
  });
});
