// Double envoi du parcours et du club, et virement au-delà du plafond. Tout est fictif.
import { club, dossier, viderBase } from "../server/helpers/base";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { envoyerClub, type SaisieClub } from "@/components/inscription/club/etat";
import { cleDEnvoi, oublierCle } from "@/components/inscription/commun/cle";
import { BlocPaiement } from "@/components/inscription/paiement/BlocPaiement";
import { modeSelonMontant, MOTIF_VIREMENT } from "@/components/inscription/paiement/mode";
import { creerInscriptionClub } from "@/server/actions/club";
import { creerDossier } from "@/server/actions/inscription";
import { definirMailer, mailerConsole } from "@/server/courriels";
import { db } from "@/server/db";
import { cleIdempotenceSchema } from "@/server/validation/inscription";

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

  it("garde le paiement en ligne sinon", () => {
    expect(rendre(false)).toContain("Continuer vers le paiement");
    expect(rendre(false)).not.toContain("J’ai déjà payé");
    expect(modeSelonMontant("en-ligne", undefined)).toBe("en-ligne");
  });
});
