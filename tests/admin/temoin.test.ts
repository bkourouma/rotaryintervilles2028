// Annonce d’un résultat : seule une action qui vient de réussir l’autorise, jamais l’adresse.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { annoncer, conclure } from "@/components/admin/conclure";
import { declarerFaits } from "@/components/admin/faits";
import { FAITS_INSCRIPTIONS } from "@/components/admin/faitsInscriptions";
import {
  consommerTemoin,
  COOKIE_TEMOIN,
  DUREE_TEMOIN_S,
  MAX_TEMOINS,
  MAX_TEMOINS_PAR_COMPTE,
  poserTemoin,
} from "@/components/admin/temoin";
import { CONNEXION_EXPIREE } from "@/components/admin/url";
import { compteConnecte } from "@/server/auth/garde";
import { AccesRefuseError } from "@/server/erreurs";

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
const FORGEE = `/admin/paiements?fait=paiement-valide&ref=${REFERENCE}`;

/** Registre d’un module, tel qu’il le déclare dans son dossier. */
const FAITS_ESSAI = declarerFaits("essai", {
  enregistre: { type: "succes", titre: "Essai enregistré", detail: "Il figure dans la liste." },
  importe: (lignes: number) => ({
    type: "information",
    titre: "Essai importé",
    detail: `Lignes reçues : ${lignes}.`,
  }),
  refuse: { type: "erreur", titre: "Envoi refusé", detail: "Choisissez un autre fichier." },
});

const connecter = (acteur: string | null) =>
  vi
    .mocked(compteConnecte)
    .mockResolvedValue(acteur ? { acteur, nom: "Compte d’essai", role: "MEMBRE" } : null);

async function reussir(reference: string | undefined = REFERENCE) {
  const formulaire = new FormData();
  formulaire.set("retour", "/admin/paiements?page=2");
  await expect(
    conclure({ ok: true, reference }, formulaire, FAITS_INSCRIPTIONS["paiement-valide"]),
  ).rejects.toThrow(/^REDIRECTION \/admin\/paiements\?page=2$/);
}

/** Rend le bandeau ; `adresse` : celle que le navigateur demande et dit avoir quittée. */
async function afficher(adresse?: string) {
  if (adresse) navigateur.entetes = { referer: adresse, "next-url": adresse };
  return renderToStaticMarkup(await BandeauResultat());
}

const registre = () =>
  (globalThis as unknown as { temoinsComite: Map<string, unknown> }).temoinsComite;

beforeEach(() => {
  registre().clear();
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
    expect(await afficher("/admin/comptes?fait=comptes.compte-cree")).toBe("");
    // Le composant ne reçoit rien de la page, donc rien de l’adresse.
    expect(BandeauResultat).toHaveLength(0);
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
    const inventes = [`paiement-valide.${REFERENCE}.compte-a`, "inscriptions.paiement-valide"];
    for (const valeur of [altere, `${jeton}x`, "", ...inventes]) {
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
      fait: FAITS_INSCRIPTIONS["paiement-valide"],
      reference: REFERENCE,
    });
  });
});

describe("faits d’un module", () => {
  it("portent le nom du module, texte fixe ou calculé", () => {
    expect(FAITS_ESSAI.enregistre).toEqual({
      code: "essai.enregistre",
      type: "succes",
      titre: "Essai enregistré",
      detail: "Il figure dans la liste.",
    });
    expect(FAITS_ESSAI.importe(3)).toMatchObject({
      code: "essai.importe",
      detail: "Lignes reçues : 3.",
    });
  });

  it("s’annoncent d’après le résultat, sur une autre page que celle du formulaire", async () => {
    const formulaire = new FormData();
    formulaire.set("retour", "/admin/essais/nouveau");
    await expect(
      conclure(
        { ok: true, id: "e1", lignes: 12 },
        formulaire,
        ({ lignes }) => FAITS_ESSAI.importe(lignes),
        { destination: ({ id }) => `/admin/essais/${id}?onglet=lignes` },
      ),
    ).rejects.toThrow(/^REDIRECTION \/admin\/essais\/e1\?onglet=lignes$/);
    const rendu = await afficher();
    expect(rendu).toContain("Essai importé");
    expect(rendu).toContain("Lignes reçues\u00A0: 12.");
    expect(rendu).toContain('role="status"');
  });

  it("reviennent au formulaire avec les paramètres d’adresse du module", async () => {
    const formulaire = new FormData();
    formulaire.set("retour", "/admin/essais?mois=2027-03&recherche=nom&statut=PAYE");
    await expect(
      conclure({ ok: true }, formulaire, FAITS_ESSAI.enregistre, { parametres: ["mois"] }),
    ).rejects.toThrow(/^REDIRECTION \/admin\/essais\?mois=2027-03$/);
  });

  it("n’annoncent rien après un refus, qui rend toutes les saisies demandées", async () => {
    const formulaire = new FormData();
    for (const id of ["a", "b"]) formulaire.append("personnes", id);
    formulaire.set("motDePasse", "secret");
    const erreurs = { personnes: ["Trop nombreuses."] };
    await expect(
      conclure({ ok: false, erreurs }, formulaire, FAITS_ESSAI.enregistre, {
        conserver: ["personnes", "absent"],
      }),
    ).resolves.toEqual({
      erreurs,
      valeurs: { personnes: "a" },
      listes: { personnes: ["a", "b"], absent: [] },
    });
    expect(navigateur.cookies.size).toBe(0);
  });

  it("n’annoncent rien si le moteur refuse la session", async () => {
    const erreurs = { _global: [new AccesRefuseError().message] };
    await expect(
      conclure({ ok: false, erreurs }, new FormData(), FAITS_ESSAI.enregistre),
    ).rejects.toThrow(`REDIRECTION ${CONNEXION_EXPIREE}`);
    expect(navigateur.cookies.size).toBe(0);
  });
});

describe("annonce d’une erreur", () => {
  it("s’affiche une fois, en alerte et sans prendre le focus", async () => {
    // Comme une route qui répond ensuite 303 : aucun formulaire, aucune redirection de Next.
    await poserTemoin("compte-a", FAITS_ESSAI.refuse);
    const rendu = await afficher();
    expect(rendu).toContain('role="alert"');
    expect(rendu).toContain("Envoi refusé");
    expect(rendu).toContain("Choisissez un autre fichier.");
    expect(rendu).not.toContain("tabindex");
    expect(await afficher()).toBe("");
  });

  it("reste liée au compte, comme une réussite qui, elle, prend le focus", async () => {
    await expect(annoncer("/admin/essais", FAITS_ESSAI.refuse)).rejects.toThrow("/admin/essais");
    connecter("compte-b");
    expect(await afficher()).toBe("");

    await poserTemoin("compte-b", FAITS_ESSAI.enregistre);
    expect(await afficher()).toContain('tabindex="-1"');
  });
});

describe("registre borné", () => {
  /** Pose un témoin et rend son jeton, comme le garderait un navigateur. */
  async function poser(acteur: string) {
    await poserTemoin(acteur, FAITS_ESSAI.enregistre);
    return navigateur.cookies.get(COOKIE_TEMOIN)!;
  }
  const lire = (acteur: string, jeton: string) => {
    navigateur.cookies.set(COOKIE_TEMOIN, jeton);
    return consommerTemoin(acteur);
  };

  it("oublie les témoins expirés à la pose suivante", async () => {
    vi.useFakeTimers();
    await poser("compte-a");
    await poser("compte-b");
    vi.advanceTimersByTime(DUREE_TEMOIN_S * 1000);
    const jeton = await poser("compte-c");
    expect([...registre().keys()]).toEqual([jeton]);
  });

  it("n’ôte à un compte trop actif que ses propres témoins, les plus anciens", async () => {
    const autre = await poser("compte-b");
    const siens: string[] = [];
    for (let i = 0; i < MAX_TEMOINS + 1; i += 1) siens.push(await poser("compte-a"));

    expect(registre().size).toBe(MAX_TEMOINS_PAR_COMPTE + 1);
    expect(await lire("compte-b", autre)).not.toBeNull();
    const [evince, ...gardes] = siens.slice(-MAX_TEMOINS_PAR_COMPTE - 1);
    expect(await lire("compte-a", evince)).toBeNull();
    for (const jeton of gardes) expect(await lire("compte-a", jeton)).not.toBeNull();
  });

  it("ne dépasse jamais sa taille : plein, il cède le plus ancien de tous", async () => {
    const jetons: string[] = [];
    for (let i = 0; i <= MAX_TEMOINS; i += 1) jetons.push(await poser(`compte-${i}`));

    expect(registre().size).toBe(MAX_TEMOINS);
    expect(await lire("compte-0", jetons[0])).toBeNull();
    expect(await lire("compte-1", jetons[1])).not.toBeNull();
    expect(await lire(`compte-${MAX_TEMOINS}`, jetons[MAX_TEMOINS])).not.toBeNull();
  });
});
