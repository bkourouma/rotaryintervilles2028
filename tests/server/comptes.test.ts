import { compteComite, MOT_DE_PASSE_TEST, viderBase } from "./helpers/base";

import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as actions from "@/server/actions/comptes";
import { connecterComite } from "@/server/actions/session";
import { estAdminConnecte, RESERVE_ADMINISTRATEUR } from "@/server/auth/garde";
import * as comptes from "@/server/comptes";
import { db } from "@/server/db";

// Chaque appareil a ses propres cookies.
const appareils = vi.hoisted(() => ({ courant: new Map<string, string>() }));

vi.mock("next/headers", () => ({
  cookies: async () => {
    const magasin = appareils.courant;
    return {
      get: (name: string) => {
        const value = magasin.get(name);
        return value === undefined ? undefined : { name, value };
      },
      set: (name: string, value: string, options: { maxAge?: number }) => {
        if (options.maxAge === 0) magasin.delete(name);
        else magasin.set(name, value);
      },
    };
  },
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.30" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const NOUVEAU = `nouveau-${randomBytes(12).toString("hex")}`;
const { MESSAGES_COMPTE } = comptes;

type Reponse = { ok: true } | { ok: false; erreurs: Record<string, string[]> };
const refus = (message: string, champ = "_global") => ({
  ok: false,
  erreurs: { [champ]: [message] },
});

/** Connecte le compte sur un nouvel appareil, qui devient l'appareil courant. */
async function connecter(email: string, motDePasse = MOT_DE_PASSE_TEST) {
  appareils.courant = new Map();
  const resultat = await connecterComite({ email, motDePasse });
  return { resultat, appareil: appareils.courant };
}

async function connecteSur(appareil: Map<string, string>) {
  appareils.courant = appareil;
  return estAdminConnecte();
}

const admin = () =>
  compteComite({ email: "admin@example.test", nom: "Admin Fictif", role: "ADMINISTRATEUR" });
const membre = () => compteComite({ email: "membre@example.test", nom: "Membre Fictif" });

const journal = async () =>
  (
    await db.journalAudit.findMany({
      where: { action: { startsWith: "COMPTE_" } },
      orderBy: { createdAt: "asc" },
    })
  ).map(({ action, acteur, cible }) => [action, acteur, cible]);

beforeEach(async () => {
  await viderBase();
  appareils.courant = new Map();
  vi.stubEnv("SESSION_SECRET", randomBytes(32).toString("hex"));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("droits", { timeout: 20_000 }, () => {
  const RESERVEES: Record<string, (cible: string) => Promise<Reponse>> = {
    listerComptes: () => actions.listerComptes(),
    creerCompte: () =>
      actions.creerCompte({ email: "x@example.test", nom: "Compte Fictif", motDePasse: NOUVEAU }),
    desactiverCompte: (id) => actions.desactiverCompte(id),
    reactiverCompte: (id) => actions.reactiverCompte(id),
    reinitialiserMotDePasse: (id) => actions.reinitialiserMotDePasse(id, NOUVEAU),
  };
  const OUVERTES: Record<string, () => Promise<Reponse>> = {
    nomsDuComite: () => actions.nomsDuComite(),
    changerMonMotDePasse: () =>
      actions.changerMonMotDePasse({
        ancienMotDePasse: MOT_DE_PASSE_TEST,
        nouveauMotDePasse: NOUVEAU,
      }),
  };

  it("classe toutes les actions exportées", () => {
    expect(Object.keys(actions).sort()).toEqual(
      [...Object.keys(RESERVEES), ...Object.keys(OUVERTES)].sort(),
    );
  });

  it.each(Object.entries({ ...RESERVEES, ...OUVERTES }))(
    "%s refuse sans session",
    async (_nom, action) => {
      const { id } = await admin();
      const avant = await db.compteComite.findMany();
      await expect(action(id)).resolves.toEqual(refus("Accès refusé."));
      expect(await db.compteComite.findMany()).toEqual(avant);
    },
  );

  it.each(Object.entries(RESERVEES))("%s refuse un MEMBRE", async (_nom, action) => {
    const { id } = await admin();
    await compteComite({ email: "inactif@example.test", actif: false });
    await connecter((await membre()).email);
    const avant = await db.compteComite.findMany();
    await expect(action(id)).resolves.toEqual(refus(RESERVE_ADMINISTRATEUR));
    expect(await db.compteComite.findMany()).toEqual(avant);
    expect(await journal()).toEqual([]);
  });

  it.each(Object.entries(RESERVEES))("%s accepte un ADMINISTRATEUR", async (nom, action) => {
    const cible = await compteComite({ actif: nom !== "reactiverCompte" });
    await connecter((await admin()).email);
    await expect(action(cible.id)).resolves.toMatchObject({ ok: true });
  });

  it.each(Object.entries(OUVERTES))("%s accepte un MEMBRE", async (_nom, action) => {
    await connecter((await membre()).email);
    await expect(action()).resolves.toMatchObject({ ok: true });
  });
});

describe("création et liste", { timeout: 20_000 }, () => {
  it("crée un MEMBRE par défaut, qui peut se connecter", async () => {
    const auteur = await admin();
    await connecter(auteur.email);
    const cree = await actions.creerCompte({
      email: " Nouveau@Example.test ",
      nom: " Compte Fictif ",
      motDePasse: NOUVEAU,
    });
    expect(cree).toEqual({ ok: true, id: expect.any(String), role: "MEMBRE" });
    const { id } = cree as { id: string };
    expect(await journal()).toEqual([["COMPTE_CREE", auteur.id, id]]);
    expect((await connecter("nouveau@example.test", NOUVEAU)).resultat).toEqual({ ok: true });
  });

  it("refuse un doublon d'adresse et les saisies invalides", async () => {
    await connecter((await admin()).email);
    const saisie = { email: "x@example.test", nom: "Compte Fictif", motDePasse: NOUVEAU };
    await expect(
      actions.creerCompte({ ...saisie, email: "ADMIN@example.test" }),
    ).resolves.toEqual(refus(MESSAGES_COMPTE.EMAIL_UTILISE, "email"));
    for (const [champ, valeur] of [
      ["email", "pas-une-adresse"],
      ["nom", " "],
      ["role", "SUPER"],
      ["motDePasse", "onze-caract"],
      ["motDePasse", `court${" ".repeat(20)}`],
      ["motDePasse", `${NOUVEAU}\n`],
    ]) {
      const resultat = await actions.creerCompte({ ...saisie, [champ]: valeur });
      expect(resultat, champ).toMatchObject({
        ok: false,
        erreurs: { [champ]: expect.any(Array) },
      });
    }
    expect((await actions.creerCompte(null)).ok).toBe(false);
    expect(await db.compteComite.count()).toBe(1);
  });

  it("donne un sel et une empreinte propres à chaque compte, jamais renvoyés", async () => {
    await connecter((await admin()).email);
    for (const email of ["a@example.test", "b@example.test"]) {
      await actions.creerCompte({ email, nom: "Compte Fictif", motDePasse: NOUVEAU });
    }
    const [a, b] = await db.compteComite.findMany({ where: { nom: "Compte Fictif" } });
    expect(a.sel).not.toBe(b.sel);
    expect(a.empreinteMotDePasse).not.toBe(b.empreinteMotDePasse);
    expect(a.empreinteMotDePasse).toMatch(/^scrypt\$32768\$8\$3\$/);

    const liste = await actions.listerComptes();
    if (!liste.ok) throw new Error("liste attendue");
    expect(liste.comptes).toHaveLength(3);
    for (const compte of liste.comptes) {
      expect(Object.keys(compte).sort()).toEqual(
        ["actif", "createdAt", "derniereConnexionLe", "email", "id", "nom", "role"].sort(),
      );
    }
  });

  it("fait du premier compte un ADMINISTRATEUR, même en parallèle", async () => {
    const crees = await Promise.all(
      ["a", "b", "c"].map((nom) =>
        comptes.creerCompte(
          { email: `${nom}@example.test`, nom: "Compte Fictif", motDePasse: NOUVEAU, role: "MEMBRE" },
          "essai",
        ),
      ),
    );
    expect(crees.map(({ role }) => role).sort()).toEqual(["ADMINISTRATEUR", "MEMBRE", "MEMBRE"]);
    expect(await db.compteComite.count({ where: { role: "ADMINISTRATEUR" } })).toBe(1);
  });

  it("donne à tout membre le nom des comptes, désactivés compris", async () => {
    const a = await admin();
    const parti = await compteComite({
      email: "parti@example.test",
      nom: "Ancien Fictif",
      actif: false,
    });
    const m = await membre();
    await connecter(m.email);
    await expect(actions.nomsDuComite()).resolves.toEqual({
      ok: true,
      noms: { [a.id]: "Admin Fictif", [parti.id]: "Ancien Fictif", [m.id]: "Membre Fictif" },
    });
  });
});

describe("désactivation et réactivation", { timeout: 20_000 }, () => {
  it("coupe la session aussitôt, et ne la fait pas revivre à la réactivation", async () => {
    const [a, m] = [await admin(), await membre()];
    const { appareil: duMembre } = await connecter(m.email);
    const { appareil: deLAdmin } = await connecter(a.email);

    await expect(actions.desactiverCompte(m.id)).resolves.toEqual({ ok: true });
    expect(await connecteSur(duMembre)).toBe(false);
    expect((await connecter(m.email)).resultat.ok).toBe(false);

    appareils.courant = deLAdmin;
    await expect(actions.desactiverCompte(m.id)).resolves.toEqual(
      refus(MESSAGES_COMPTE.DEJA_DESACTIVE),
    );
    await expect(actions.reactiverCompte(m.id)).resolves.toEqual({ ok: true });
    await expect(actions.reactiverCompte(m.id)).resolves.toEqual(
      refus(MESSAGES_COMPTE.DEJA_ACTIF),
    );
    expect(await connecteSur(duMembre)).toBe(false);
    expect((await connecter(m.email)).resultat).toEqual({ ok: true });
    expect(await journal()).toEqual([
      ["COMPTE_DESACTIVE", a.id, m.id],
      ["COMPTE_REACTIVE", a.id, m.id],
    ]);
  });

  it("refuse un identifiant invalide ou inconnu", async () => {
    await connecter((await admin()).email);
    for (const action of [actions.desactiverCompte, actions.reactiverCompte]) {
      await expect(action("inconnu")).resolves.toEqual(refus(MESSAGES_COMPTE.INTROUVABLE));
      await expect(action({ not: "" })).resolves.toMatchObject({
        erreurs: { compteId: expect.any(Array) },
      });
    }
  });

  it("protège le dernier administrateur actif", async () => {
    const a = await admin();
    await membre();
    await compteComite({ email: "b@example.test", role: "ADMINISTRATEUR", actif: false });
    await connecter(a.email);
    await expect(actions.desactiverCompte(a.id)).resolves.toEqual(
      refus(MESSAGES_COMPTE.DERNIER_ADMINISTRATEUR),
    );
    // La transaction est annulée : la session n'est pas coupée.
    await expect(estAdminConnecte()).resolves.toBe(true);
    expect(await journal()).toEqual([]);
  });

  it("garde un administrateur quand tous se désactivent en même temps", async () => {
    const administrateurs = await Promise.all(
      ["a", "b", "c", "d"].map((nom) =>
        compteComite({ email: `${nom}@example.test`, role: "ADMINISTRATEUR" }),
      ),
    );
    await connecter(administrateurs[0].email);
    const issues = await Promise.allSettled(
      administrateurs.map(({ id }) => comptes.desactiverCompte(id, administrateurs[0].id)),
    );
    expect(issues.filter(({ status }) => status === "rejected")).toEqual([
      {
        status: "rejected",
        reason: expect.objectContaining({ message: MESSAGES_COMPTE.DERNIER_ADMINISTRATEUR }),
      },
    ]);
    expect(await db.compteComite.count({ where: { actif: true } })).toBe(1);
    expect(await journal()).toHaveLength(3);
  });
});

describe("mots de passe", { timeout: 20_000 }, () => {
  it("réinitialise celui d'un autre et coupe ses sessions", async () => {
    const [a, m] = [await admin(), await membre()];
    const { appareil: duMembre } = await connecter(m.email);
    await connecter(a.email);
    await expect(actions.reinitialiserMotDePasse(m.id, "trop-court")).resolves.toMatchObject({
      erreurs: { motDePasse: expect.any(Array) },
    });
    await expect(actions.reinitialiserMotDePasse("inconnu", NOUVEAU)).resolves.toEqual(
      refus(MESSAGES_COMPTE.INTROUVABLE),
    );
    await expect(actions.reinitialiserMotDePasse(a.id, NOUVEAU)).resolves.toEqual(
      refus(MESSAGES_COMPTE.SON_PROPRE_COMPTE),
    );
    await expect(actions.reinitialiserMotDePasse(m.id, NOUVEAU)).resolves.toEqual({ ok: true });

    expect(await connecteSur(duMembre)).toBe(false);
    expect((await connecter(m.email)).resultat.ok).toBe(false);
    expect((await connecter(m.email, NOUVEAU)).resultat).toEqual({ ok: true });
    expect(await journal()).toEqual([["COMPTE_MOT_DE_PASSE_REINITIALISE", a.id, m.id]]);
  });

  const changer = (nouveauMotDePasse: string, ancienMotDePasse = MOT_DE_PASSE_TEST) =>
    actions.changerMonMotDePasse({ ancienMotDePasse, nouveauMotDePasse });

  it("change le sien : la session en cours reste, les autres tombent", async () => {
    const m = await membre();
    const { appareil: ailleurs } = await connecter(m.email);
    const { appareil: ici } = await connecter(m.email);
    const copie = new Map(ici);

    await expect(changer(NOUVEAU)).resolves.toEqual({ ok: true });
    expect(await connecteSur(ici)).toBe(true);
    expect(await connecteSur(ailleurs)).toBe(false);
    // Un cookie volé avant le changement ne vaut plus rien.
    expect(await connecteSur(copie)).toBe(false);
    expect((await connecter(m.email)).resultat.ok).toBe(false);
    expect((await connecter(m.email, NOUVEAU)).resultat).toEqual({ ok: true });
    expect(await journal()).toEqual([["COMPTE_MOT_DE_PASSE_CHANGE", m.id, m.id]]);
  });

  it("refuse un nouveau mot de passe trop court ou identique", async () => {
    await connecter((await membre()).email);
    await expect(changer("trop-court")).resolves.toMatchObject({
      erreurs: { nouveauMotDePasse: expect.any(Array) },
    });
    await expect(changer(MOT_DE_PASSE_TEST.normalize("NFD"))).resolves.toEqual(
      refus(MESSAGES_COMPTE.IDENTIQUE, "nouveauMotDePasse"),
    );
    await expect(estAdminConnecte()).resolves.toBe(true);
  });

  it("exige l'ancien et limite les essais, même en parallèle", async () => {
    await connecter((await membre()).email);
    const resultats = await Promise.all(
      Array.from({ length: comptes.MAX_CHANGEMENTS + 3 }, () => changer(NOUVEAU, "faux")),
    );
    const incorrects = resultats.filter((r) => !r.ok && r.erreurs.ancienMotDePasse);
    expect(incorrects).toHaveLength(comptes.MAX_CHANGEMENTS);
    await expect(changer(NOUVEAU)).resolves.toEqual(refus(MESSAGES_COMPTE.TROP_DE_CHANGEMENTS));
    await expect(estAdminConnecte()).resolves.toBe(true);
  });

  it("n'aboutit qu'une fois si deux changements partent ensemble", async () => {
    await connecter((await membre()).email);
    const resultats = await Promise.all([changer(NOUVEAU), changer(`${NOUVEAU}-bis`)]);
    expect(resultats.filter(({ ok }) => ok)).toHaveLength(1);
    expect(resultats).toContainEqual(refus(MESSAGES_COMPTE.MODIFIE_ENTRE_TEMPS));
    await expect(estAdminConnecte()).resolves.toBe(true);
  });
});
