// Comptes du comité : actions de formulaire branchées sur le vrai moteur, base de test.
import { compteComite, MOT_DE_PASSE_TEST, viderBase } from "../server/helpers/base";

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { rappelMasque } from "@/components/admin/comptes/cookiesComite";
import { RappelMotDePasse } from "@/components/admin/comptes/RappelMotDePasse";
import {
  masquerRappel,
  soumettreChangement,
  soumettreConnexion,
  soumettreCreation,
  soumettreDesactivation,
  soumettreReactivation,
  soumettreReinitialisation,
} from "@/components/admin/comptes/soumissions";
import { seDeconnecter } from "@/components/admin/soumissionsSession";
import { FAITS_COMPTES } from "@/components/admin/comptes/faits";
import { consommerTemoin } from "@/components/admin/temoin";
import PageComptes from "@/app/admin/(espace)/comptes/page";
import * as moteur from "@/server/actions/comptes";
import { verifierMotDePasse } from "@/server/auth/motDePasse";
import { ouvrirSession } from "@/server/auth/session";
import { db } from "@/server/db";

const bocal = vi.hoisted(() => new Map<string, { valeur: string; chemin?: string }>());

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (nom: string) => {
      const cookie = bocal.get(nom);
      return cookie ? { name: nom, value: cookie.valeur } : undefined;
    },
    set: (nom: string, valeur: string, options: { maxAge?: number; path?: string }) => {
      if (options.maxAge === 0) bocal.delete(nom);
      else bocal.set(nom, { valeur, chemin: options.path });
    },
  }),
  headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  RedirectType: { push: "push", replace: "replace" },
  usePathname: () => "/admin/comptes",
  redirect: (adresse: string) => {
    throw new Error(`REDIRECTION ${adresse}`);
  },
}));

const NOUVEAU = "phrase-fictive-toute-neuve";
const RETOUR = /^REDIRECTION \/admin\/comptes$/;
const RESERVE = "Cette opération est réservée aux administrateurs du comité.";

function formulaire(champs: Record<string, string>) {
  const donnees = new FormData();
  donnees.set("retour", "/admin/comptes");
  for (const [nom, valeur] of Object.entries(champs)) donnees.set(nom, valeur);
  return donnees;
}

const comptes = async () => ({
  admin: await compteComite({ email: "admin@example.test", role: "ADMINISTRATEUR" }),
  membre: await compteComite({ email: "membre@example.test" }),
});
const relire = (id: string) => db.compteComite.findUniqueOrThrow({ where: { id } });

beforeEach(async () => {
  process.env.SESSION_SECRET = "secret-de-test-manifestement-fictif-0123456789";
  bocal.clear();
  await viderBase();
});

describe("un membre appelle directement les actions de compte", () => {
  it("est refusé partout, sans rien changer", async () => {
    const { admin, membre } = await comptes();
    await ouvrirSession(membre);
    const refus = { erreurs: { _global: [RESERVE] } };

    await expect(
      soumettreCreation(
        {},
        formulaire({
          nom: "Intrus Fictif",
          email: "intrus@example.test",
          role: "ADMINISTRATEUR",
          motDePasse: NOUVEAU,
        }),
      ),
    ).resolves.toMatchObject(refus);
    await expect(
      soumettreDesactivation({}, formulaire({ compteId: admin.id })),
    ).resolves.toMatchObject(refus);
    await expect(
      soumettreReactivation({}, formulaire({ compteId: admin.id })),
    ).resolves.toMatchObject(refus);
    await expect(
      soumettreReinitialisation({}, formulaire({ compteId: admin.id, motDePasse: NOUVEAU })),
    ).resolves.toMatchObject(refus);
    await expect(moteur.listerComptes()).resolves.toEqual({ ok: false, ...refus });

    expect(await db.compteComite.count()).toBe(2);
    expect(await relire(admin.id)).toEqual(admin);
  });

  it("reçoit la page réservée, sans aucun compte", async () => {
    const { membre } = await comptes();
    await ouvrirSession(membre);
    const page = renderToStaticMarkup(await PageComptes());
    expect(page).toContain("réservée aux administrateurs");
    expect(page).not.toContain("@example.test");
  });
});

describe("gestion des comptes par un administrateur", () => {
  it("crée un compte sans jamais rendre le mot de passe", async () => {
    const { admin } = await comptes();
    await ouvrirSession(admin);
    const saisie = {
      nom: "Nouveau Fictif",
      email: "membre@example.test",
      role: "MEMBRE",
      motDePasse: NOUVEAU,
    };

    const etat = await soumettreCreation({}, formulaire(saisie));
    expect(etat.erreurs?.email).toEqual(["Un compte utilise déjà cette adresse e-mail."]);
    expect(etat.valeurs).toEqual({ nom: saisie.nom, email: saisie.email, role: "MEMBRE" });
    expect(JSON.stringify(etat)).not.toContain(NOUVEAU);

    await expect(
      soumettreCreation({}, formulaire({ ...saisie, email: "nouveau@example.test" })),
    ).rejects.toThrow(RETOUR);
    expect(await consommerTemoin(admin.id)).toMatchObject({
      fait: FAITS_COMPTES["compte-cree"],
    });
  });

  it("désactive, réactive, réinitialise, mais pas son propre compte", async () => {
    const { admin, membre } = await comptes();
    await ouvrirSession(admin);
    const cible = formulaire({ compteId: membre.id, motDePasse: NOUVEAU });

    for (const [soumettre, code] of [
      [soumettreDesactivation, "compte-desactive"],
      [soumettreReactivation, "compte-reactive"],
      [soumettreReinitialisation, "mot-de-passe-reinitialise"],
    ] as const) {
      await expect(soumettre({}, cible)).rejects.toThrow(RETOUR);
      expect(await consommerTemoin(admin.id)).toMatchObject({ fait: FAITS_COMPTES[code] });
    }

    const soi = formulaire({ compteId: admin.id, motDePasse: NOUVEAU });
    const refusee = await soumettreDesactivation({}, soi);
    expect(refusee.erreurs?._global?.[0]).toContain("votre propre compte");
    const reinitialisation = await soumettreReinitialisation({}, soi);
    expect(reinitialisation.erreurs?._global?.[0]).toContain("Pour votre propre compte");
    expect((await relire(admin.id)).actif).toBe(true);
  });
});

describe("changement de son mot de passe", () => {
  const saisie = (confirmation: string) =>
    formulaire({
      retour: "/admin/mon-compte",
      ancienMotDePasse: MOT_DE_PASSE_TEST,
      nouveauMotDePasse: NOUVEAU,
      confirmation,
    });

  it("vérifie la confirmation avant d’appeler le moteur", async () => {
    const { membre } = await comptes();
    await ouvrirSession(membre);

    const etat = await soumettreChangement({}, saisie(`${NOUVEAU}x`));
    expect(etat).toEqual({ erreurs: { confirmation: [expect.stringContaining("identiques")] } });
    expect(await relire(membre.id)).toEqual(membre);
    expect(await rappelMasque(membre.id)).toBe(false);
  });

  it("change le mot de passe et retire le rappel de ce seul compte", async () => {
    const { admin, membre } = await comptes();
    await ouvrirSession(membre);

    await expect(soumettreChangement({}, saisie(NOUVEAU))).rejects.toThrow(
      /^REDIRECTION \/admin\/mon-compte$/,
    );
    expect(await consommerTemoin(membre.id)).toMatchObject({
      fait: FAITS_COMPTES["mot-de-passe-change"],
    });
    expect(await verifierMotDePasse(NOUVEAU, await relire(membre.id))).toBe(true);
    expect(await rappelMasque(membre.id)).toBe(true);
    expect(await rappelMasque(admin.id)).toBe(false);
  });
});

describe("rappel du mot de passe initial", () => {
  it("se masque par compte, sans donnée lisible dans le cookie", async () => {
    const { admin, membre } = await comptes();
    await ouvrirSession(membre);
    await masquerRappel();
    await ouvrirSession(admin);
    expect(await rappelMasque(admin.id)).toBe(false);
    await masquerRappel();

    expect(await rappelMasque(membre.id)).toBe(true);
    expect(await rappelMasque(admin.id)).toBe(true);
    const cookie = bocal.get("comite_rappel_mdp");
    expect(cookie?.chemin).toBe("/admin");
    expect(cookie?.valeur).toMatch(/^[0-9a-f]{16}\.[0-9a-f]{16}$/);
  });

  it("s’affiche seul, puis plus du tout pour ce compte", async () => {
    const { membre } = await comptes();
    await ouvrirSession(membre);
    expect(renderToStaticMarkup(await RappelMotDePasse())).toContain('href="/admin/mon-compte"');
    await masquerRappel();
    expect(await RappelMotDePasse()).toBeNull();
  });

  it("ne se masque pas sans session", async () => {
    await expect(masquerRappel()).rejects.toThrow("REDIRECTION /admin/connexion");
    expect(bocal.has("comite_rappel_mdp")).toBe(false);
  });
});

describe("connexion et déconnexion", () => {
  const recherches = ["comite_recherche_dossiers", "comite_recherche_clubs"];
  const garderRecherches = () => {
    for (const nom of recherches) bocal.set(nom, { valeur: "essai", chemin: "/admin" });
  };

  it("garde l’adresse après un refus, jamais le mot de passe", async () => {
    await comptes();
    const etat = await soumettreConnexion(
      {},
      formulaire({ email: "membre@example.test", motDePasse: NOUVEAU }),
    );
    expect(etat).toEqual({
      erreurs: { _global: ["Adresse e-mail ou mot de passe incorrect."] },
      valeurs: { email: "membre@example.test" },
    });
  });

  it("efface les recherches gardées, à la connexion comme à la déconnexion", async () => {
    await comptes();
    garderRecherches();
    await expect(
      soumettreConnexion(
        {},
        formulaire({ email: "membre@example.test", motDePasse: MOT_DE_PASSE_TEST }),
      ),
    ).rejects.toThrow(/^REDIRECTION \/admin$/);
    expect(recherches.some((nom) => bocal.has(nom))).toBe(false);

    garderRecherches();
    await expect(seDeconnecter()).rejects.toThrow("REDIRECTION /admin/connexion");
    expect(recherches.some((nom) => bocal.has(nom))).toBe(false);
    expect(bocal.has("comite_session")).toBe(false);
  });
});
