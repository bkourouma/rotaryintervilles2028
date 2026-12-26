// Suite des actions, relais sans JavaScript et confirmation d’un envoi.
// Next et la session sont simulés : aucune base, aucun serveur.
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  entetes: new Headers(),
  compte: null as { acteur: string } | null,
  detail: null as unknown,
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (nom: string) => {
      const value = etat.cookies.get(nom);
      return value === undefined ? undefined : { name: nom, value };
    },
    set: (nom: string, value: string) => void etat.cookies.set(nom, value),
  }),
  headers: async () => etat.entetes,
}));

class Redirection extends Error {
  constructor(readonly adresse: string) {
    super(`redirection vers ${adresse}`);
  }
}
vi.mock("next/navigation", () => ({
  redirect: (adresse: string) => {
    throw new Redirection(adresse);
  },
  RedirectType: { replace: "replace", push: "push" },
}));

vi.mock("@/server/auth/garde", () => ({
  compteConnecte: async () => etat.compte,
}));
vi.mock("@/server/auth/session", () => ({ nomCookie: (nom: string) => nom }));
vi.mock("@/server/documents/actions/lectures", () => ({
  detailDocument: async () => etat.detail,
}));
vi.mock("@/server/documents/actions/documents", () => ({}));
vi.mock("@/server/documents/actions/liens", () => ({}));

import {
  confirmerDepot,
  confirmerVersion,
} from "@/components/admin/documents/fiche/actions";
import { conclure } from "@/components/admin/conclure";
import { declarerFaits } from "@/components/admin/faits";
import {
  CONSEIL_FORMATS,
  refusDeType,
} from "@/components/admin/documents/partage/fichiers";
import { relayer } from "@/components/admin/documents/partage/relais";
import { apostrophes } from "@/components/admin/format";
import { consommerTemoin } from "@/components/admin/temoin";
import { CONNEXION_EXPIREE } from "@/components/admin/url";
import { AccesRefuseError } from "@/server/erreurs";
import { MESSAGES_FICHIER } from "@/server/projet/stockage";
import { messageTropGros } from "@/server/projet/stockage/types";

const { fait: ANNONCE } = declarerFaits("essai", {
  fait: { type: "succes", titre: "Fait", detail: "C’est enregistré." },
});

/** Adresse de la redirection levée par `appel`. */
async function redirection(appel: Promise<unknown>): Promise<string> {
  try {
    await appel;
  } catch (erreur) {
    if (erreur instanceof Redirection) return erreur.adresse;
    throw erreur;
  }
  throw new Error("Aucune redirection.");
}

beforeEach(() => {
  etat.cookies.clear();
  etat.entetes = new Headers();
  etat.compte = { acteur: "compte-a" };
  etat.detail = null;
});
describe("conclusion d’une action", () => {
  const formulaire = () => {
    const saisies = new FormData();
    saisies.set("titre", "Saisi");
    saisies.set("secret", "non rendu");
    return saisies;
  };

  it("annonce puis redirige en cas de succès", async () => {
    const adresse = await redirection(
      conclure({ ok: true }, formulaire(), ANNONCE, {
        destination: "/admin/documents",
      }),
    );
    expect(adresse).toBe("/admin/documents");
    expect(await consommerTemoin("compte-a")).toMatchObject({ fait: ANNONCE });
  });

  it("rend les erreurs et les seules saisies demandées", async () => {
    const erreurs = { titre: ["Trop court."] };
    expect(
      await conclure({ ok: false, erreurs }, formulaire(), ANNONCE, {
        conserver: ["titre"],
      }),
    ).toEqual({
      erreurs,
      valeurs: { titre: "Saisi" },
      listes: { titre: ["Saisi"] },
    });
    expect(etat.cookies.size).toBe(0);
  });

  it("mène à la connexion quand la session est refusée", async () => {
    const resultat = {
      ok: false as const,
      erreurs: { _global: [new AccesRefuseError().message] },
    };
    expect(await redirection(conclure(resultat, formulaire(), ANNONCE))).toBe(
      CONNEXION_EXPIREE,
    );
  });
});

describe("conseil de format", () => {
  it("ne suit que le refus de type du moteur", () => {
    expect(refusDeType([MESSAGES_FICHIER.TYPE_REFUSE])).toBe(true);
    expect(refusDeType([apostrophes(MESSAGES_FICHIER.TYPE_REFUSE)])).toBe(true);
    for (const autre of [
      MESSAGES_FICHIER.CONTENU_REFUSE,
      MESSAGES_FICHIER.VIDE,
      messageTropGros(1024 * 1024),
    ]) {
      expect(refusDeType([autre])).toBe(false);
    }
    expect(refusDeType(undefined)).toBe(false);
  });
});

describe("relais sans JavaScript", () => {
  const relais = (statut: number, corps: unknown) =>
    relayer(new Request("http://localhost/envoi", { method: "POST" }), {
      traiter: async () => Response.json(corps, { status: statut }),
      retour: "/admin/documents/deposer",
      succes: (id) => ({
        destination: `/admin/documents/fiche/${id}`,
        fait: ANNONCE,
      }),
    });

  it("renvoie à la connexion sans session", async () => {
    const reponse = await relais(401, { ok: false, erreurs: {} });
    expect(reponse.status).toBe(303);
    expect(reponse.headers.get("Location")).toBe(CONNEXION_EXPIREE);
    expect(etat.cookies.size).toBe(0);
  });

  it("mène à la destination avec l’annonce", async () => {
    const reponse = await relais(201, { ok: true, id: "abc" });
    expect(reponse.status).toBe(303);
    expect(reponse.headers.get("Location")).toBe("/admin/documents/fiche/abc");
    expect(await consommerTemoin("compte-a")).toMatchObject({ fait: ANNONCE });
  });

  it.each([
    [MESSAGES_FICHIER.TYPE_REFUSE, true],
    [MESSAGES_FICHIER.CONTENU_REFUSE, false],
  ])("revient au formulaire après un refus (%s)", async (message, conseil) => {
    const reponse = await relais(400, {
      ok: false,
      erreurs: { fichier: [message] },
    });
    expect(reponse.headers.get("Location")).toBe("/admin/documents/deposer");
    const annonce = await consommerTemoin("compte-a");
    expect(annonce?.fait.type).toBe("erreur");
    expect(annonce?.fait.detail).toContain(apostrophes(message));
    expect(annonce?.fait.detail.includes(CONSEIL_FORMATS)).toBe(conseil);
  });
});

describe("confirmation d’un envoi sur un document invisible", () => {
  it.each([
    ["dépôt", confirmerDepot],
    ["version", confirmerVersion],
  ])("refuse proprement, sans titre (%s)", async (_, confirmer) => {
    etat.detail = {
      ok: false,
      erreurs: { _global: ["Document introuvable."] },
    };
    expect(await redirection(confirmer("abc"))).toBe("/admin/documents");
    expect(await consommerTemoin("compte-a")).toMatchObject({
      fait: { type: "erreur", titre: "Document introuvable" },
    });
  });
});
