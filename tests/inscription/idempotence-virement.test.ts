// Double envoi du parcours et du club, et virement au-delà du plafond. Tout est fictif.
import { club, dossier, viderBase } from "../server/helpers/base";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { envoyerClub, type SaisieClub } from "@/components/inscription/club/etat";
import { cleDEnvoi, oublierCle } from "@/components/inscription/commun/cle";
import {
  lireDossierCree,
  memoriserCreation,
  memoriserDossier,
} from "@/components/inscription/commun/memoire";
import {
  BlocPaiement,
  ChoixMoyen,
  OPTIONS_MOYEN,
} from "@/components/inscription/paiement/BlocPaiement";
import { modeSelonMontant, MOTIF_VIREMENT } from "@/components/inscription/paiement/mode";
import { creerInscriptionClub } from "@/server/actions/club";
import { creerDossier } from "@/server/actions/inscription";
import { definirMailer, mailerConsole } from "@/server/courriels";
import { db } from "@/server/db";
import { refuseEnLigne } from "@/server/paiement/plafond";
import { cleIdempotenceSchema } from "@/server/validation/inscription";

vi.mock("@/server/paiement/plafond", async (importer) => {
  const reel = await importer<typeof import("@/server/paiement/plafond")>();
  return { ...reel, refuseEnLigne: vi.fn(reel.refuseEnLigne) };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const saisieClub: SaisieClub = {
  nomClub: "Club Exemple",
  ville: "Ville Exemple",
  nom: "Testeur",
  prenoms: "Exemple",
  fonction: "Secrétaire",
  email: "testeur@example.test",
  telephone: "0700000000",
  nombreDelegues: "",
  consentement: true,
  accordInformation: false,
};

beforeEach(async () => {
  await viderBase();
  definirMailer({ envoyer: async () => {} });
  oublierCle("dossier");
  oublierCle("club");
});
afterAll(() => definirMailer(mailerConsole));

describe("clé d’idempotence", () => {
  it("garde la clé tant que la saisie ne change pas, et en tire une autre ensuite", () => {
    const premiere = cleDEnvoi("dossier", { nom: "A" });
    expect(cleIdempotenceSchema.parse(premiere)).toBe(premiere);
    expect(cleDEnvoi("dossier", { nom: "A" })).toBe(premiere);
    expect(cleDEnvoi("dossier", { nom: "B" })).not.toBe(premiere);
    oublierCle("dossier");
    expect(cleDEnvoi("dossier", { nom: "A" })).not.toBe(premiere);
  });

  it("double envoi d’un dossier individuel : un seul dossier", async () => {
    const entree = dossier();
    const envoyer = () =>
      creerDossier({ ...entree, cleIdempotence: cleDEnvoi("dossier", entree) });
    const premier = await envoyer();
    expect(premier.ok).toBe(true);
    await expect(envoyer()).resolves.toEqual(premier);
    expect(await db.dossierInscription.count()).toBe(1);
  });

  it("club : réponse perdue puis nouvel envoi, un seul dossier", async () => {
    let perdre = true;
    const creer = async (entree: unknown) => {
      const resultat = await creerInscriptionClub(entree);
      if (perdre) {
        perdre = false;
        throw new Error("réponse perdue");
      }
      return resultat;
    };
    expect((await envoyerClub(saisieClub, creer)).type).toBe("erreur");
    expect((await envoyerClub(saisieClub, creer)).type).toBe("cree");
    expect(await db.inscriptionClub.count()).toBe(1);
  });

  it("le modèle de club des essais reste accepté avec une clé", async () => {
    const resultat = await creerInscriptionClub(
      club({ cleIdempotence: cleDEnvoi("club", club()) }),
    );
    expect(resultat.ok).toBe(true);
  });
});

describe("montant au-delà du plafond", () => {
  const rendre = (virementRequis: boolean) =>
    renderToStaticMarkup(
      createElement(BlocPaiement, {
        mode: "en-ligne",
        genre: "dossier",
        reference: "DAL-TEST2345",
        email: "testeur@example.test",
        montantFcfa: 9_999_999,
        virementRequis,
        onStatut: () => {},
      }),
    ).replace(/\u00A0/g, " ");

  it("propose la déclaration d’un virement, dit pourquoi, sans paiement en ligne", () => {
    const html = rendre(true);
    expect(html).toContain(MOTIF_VIREMENT.replace(/\u00A0/g, " "));
    expect(html).toContain("J’ai déjà payé");
    expect(html).not.toContain("Continuer vers le paiement");
    expect(html).not.toMatch(/plateforme|cinetpay|carte bancaire/i);
  });

  const choix = (virementRequis: boolean) =>
    renderToStaticMarkup(createElement(ChoixMoyen, { virementRequis })).replace(/\u00A0/g, " ");

  it("n’offre que le virement, sans liste, et le transmet", () => {
    const html = choix(true);
    expect(html).toContain('<input type="hidden" name="moyen" value="VIREMENT"/>');
    expect(html).toContain("virement bancaire");
    expect(html.match(/<input/g)).toHaveLength(1);
    expect(html).not.toMatch(/Orange|MTN|Moov|Wave|type="radio"|plateforme|cinetpay/i);
  });

  it("offre tous les moyens déclarables quand le virement n’est pas imposé", () => {
    const html = choix(false);
    for (const { valeur } of OPTIONS_MOYEN) expect(html).toContain(`value="${valeur}"`);
    expect(html.match(/type="radio"/g)).toHaveLength(OPTIONS_MOYEN.length);
  });

  it("garde le paiement en ligne sinon", () => {
    expect(rendre(false)).toContain("Continuer vers le paiement");
    expect(rendre(false)).not.toContain("J’ai déjà payé");
    expect(modeSelonMontant("en-ligne", undefined)).toBe("en-ligne");
  });
});

describe("virement signalé dès la création", () => {
  afterEach(() => vi.unstubAllEnvs());

  // Le refus du paiement en ligne est simulé ; `mockReset` rend ensuite la règle réelle.
  const refuser = () => vi.mocked(refuseEnLigne).mockReturnValue(true);
  afterEach(() => vi.mocked(refuseEnLigne).mockReset());

  it("dossier et club : drapeau présent, y compris quand la clé retrouve le dossier", async () => {
    refuser();
    const entree = { ...dossier(), cleIdempotence: cleDEnvoi("dossier", dossier()) };
    const premier = await creerDossier(entree);
    expect(premier).toMatchObject({ ok: true, virementRequis: true });
    await expect(creerDossier(entree)).resolves.toEqual(premier);
    const entreeClub = club({ cleIdempotence: cleDEnvoi("club", club()) });
    await expect(creerInscriptionClub(entreeClub)).resolves.toMatchObject({ virementRequis: true });
    await expect(creerInscriptionClub(entreeClub)).resolves.toMatchObject({ virementRequis: true });
  });

  it("absent quand le paiement en ligne accepte le montant", async () => {
    expect(await creerDossier(dossier())).not.toHaveProperty("virementRequis");
    expect(await creerInscriptionClub(club())).not.toHaveProperty("virementRequis");
  });

  it("survit au rechargement et aux écritures sans indication", () => {
    const valeurs = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (cle: string) => valeurs.get(cle) ?? null,
      setItem: (cle: string, valeur: string) => valeurs.set(cle, valeur),
      removeItem: (cle: string) => valeurs.delete(cle),
    });
    const cree = {
      genre: "dossier" as const,
      reference: "DAL-TEST2345",
      email: "testeur@example.test",
      montantFcfa: 9_999_999,
      statut: "EN_ATTENTE_PAIEMENT" as const,
    };
    memoriserCreation({ ...cree, virementRequis: true });
    memoriserDossier(cree);
    expect(lireDossierCree("dossier")?.virementRequis).toBe(true);
    memoriserDossier({ ...cree, virementRequis: false });
    expect(lireDossierCree("dossier")).not.toHaveProperty("virementRequis");
    vi.unstubAllGlobals();
  });
});
