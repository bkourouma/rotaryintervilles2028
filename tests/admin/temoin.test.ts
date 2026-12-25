// Annonce d’un résultat : seule une action qui vient de réussir l’autorise, jamais l’adresse.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { annoncer } from "@/components/admin/conclure";
import { COOKIE_TEMOIN, DUREE_TEMOIN_S } from "@/components/admin/temoin";
import { compteConnecte } from "@/server/auth/garde";

interface Options {
  httpOnly: boolean;
  sameSite: string;
  secure: boolean;
  path: string;
  maxAge: number;
}

const navigateur = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  options: undefined as unknown,
  entetes: {} as Record<string, string>,
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (nom: string) => {
      const value = navigateur.cookies.get(nom);
      return value === undefined ? undefined : { name: nom, value };
    },
    set: (nom: string, valeur: string, options: Options) => {
      navigateur.cookies.set(nom, valeur);
      navigateur.options = options;
    },
  }),
  headers: async () => new Headers(navigateur.entetes),
}));
vi.mock("next/navigation", () => ({
  RedirectType: { push: "push", replace: "replace" },
  redirect: (adresse: string) => {
    throw new Error(`REDIRECTION ${adresse}`);
  },
}));
vi.mock("@/server/auth/garde", () => ({ compteConnecte: vi.fn() }));

const REFERENCE = "DAL-ABCD2345";
const FORGEE = { fait: "paiement-valide", ref: REFERENCE };

const connecter = (acteur: string | null) =>
  vi
    .mocked(compteConnecte)
    .mockResolvedValue(acteur ? { acteur, nom: "Compte d’essai", role: "MEMBRE" } : null);

async function reussir(reference: string | undefined = REFERENCE) {
  const formulaire = new FormData();
  formulaire.set("retour", "/admin/paiements?page=2");
  await expect(annoncer(formulaire, "paiement-valide", reference)).rejects.toThrow(
    /^REDIRECTION \/admin\/paiements\?page=2$/,
  );
}

const afficher = async (parametres = {}) =>
  renderToStaticMarkup(await BandeauResultat({ parametres }));

beforeEach(() => {
  navigateur.cookies.clear();
  navigateur.options = undefined;
  navigateur.entetes = {};
  connecter("compte-a");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("témoin d’une action réussie", () => {
  it("annonce le résultat et sa référence au compte qui vient d’agir", async () => {
    await reussir();
    const rendu = await afficher();
    expect(rendu).toContain("Paiement validé");
    expect(rendu).toContain(`href="/admin/dossiers/${REFERENCE}"`);
  });

  it("pose un cookie réservé au serveur, bref, sans rien de lisible", async () => {
    await reussir();
    expect(navigateur.options).toEqual({
      httpOnly: true,
      sameSite: "strict",
      secure: false,
      path: "/admin",
      maxAge: DUREE_TEMOIN_S,
    });
    expect(navigateur.cookies.get(COOKIE_TEMOIN)).toMatch(/^[\w-]{43}$/);

    vi.stubEnv("NODE_ENV", "production");
    await reussir();
    expect(navigateur.options).toMatchObject({ secure: true });
  });

  it("ne reprend pas une référence mal formée", async () => {
    await reussir("texte libre");
    const rendu = await afficher();
    expect(rendu).toContain("Paiement validé");
    expect(rendu).not.toContain("texte libre");
  });
});

describe("rien n’est annoncé", () => {
  it("d’après la seule adresse", async () => {
    expect(await afficher(FORGEE)).toBe("");
    expect(await afficher({ fait: "compte-cree" })).toBe("");
  });

  it("à un autre compte, et le témoin est perdu", async () => {
    await reussir();
    connecter("compte-b");
    expect(await afficher(FORGEE)).toBe("");
    connecter("compte-a");
    expect(await afficher(FORGEE)).toBe("");
  });

  it("une seconde fois avec le même témoin", async () => {
    await reussir();
    expect(await afficher()).toContain("Paiement validé");
    expect(navigateur.cookies.has(COOKIE_TEMOIN)).toBe(true);
    expect(await afficher(FORGEE)).toBe("");
  });

  it("une fois le témoin expiré, même si le cookie est encore présenté", async () => {
    vi.useFakeTimers();
    await reussir();
    vi.advanceTimersByTime(DUREE_TEMOIN_S * 1000);
    expect(await afficher(FORGEE)).toBe("");
  });

  it("avec un témoin altéré ou inventé", async () => {
    await reussir();
    const jeton = navigateur.cookies.get(COOKIE_TEMOIN)!;
    const altere = (jeton[0] === "A" ? "B" : "A") + jeton.slice(1);
    for (const valeur of [altere, `${jeton}x`, "", `paiement-valide.${REFERENCE}.compte-a`]) {
      navigateur.cookies.set(COOKIE_TEMOIN, valeur);
      expect(await afficher(FORGEE)).toBe("");
    }
  });

  it("si la session est coupée pendant l’action", async () => {
    connecter(null);
    await reussir();
    expect(navigateur.cookies.size).toBe(0);
  });
});

describe("rendus parasites", () => {
  it("ne consomme pas le témoin pour une page chargée d’avance", async () => {
    await reussir();
    navigateur.entetes = { "sec-purpose": "prefetch;prerender" };
    expect(await afficher()).toBe("");
    navigateur.entetes = {};
    expect(await afficher()).toContain("Paiement validé");
  });

  it("partage les témoins entre deux copies du module", async () => {
    await reussir();
    vi.resetModules();
    const copie = await import("@/components/admin/temoin");
    await expect(copie.consommerTemoin("compte-a")).resolves.toMatchObject({
      code: "paiement-valide",
      reference: REFERENCE,
    });
  });
});
