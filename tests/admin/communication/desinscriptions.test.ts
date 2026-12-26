// Écran « Désinscriptions » : droits, affichage des contacts, page et actions.
import {
  administrateur,
  compte,
  habilite,
  profil,
  seConnecter,
  viderCommunication,
} from "../../server/communication/helpers";

import { createElement, type ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import PageDesinscriptions from "@/app/admin/(espace)/communication/desinscriptions/page";
import {
  soumettreDesabonnement,
  soumettreRetablissement,
} from "@/components/admin/communication/desinscriptions/actions";
import {
  contactDe,
  droitsDesinscriptions,
} from "@/components/admin/communication/desinscriptions/affichage";
import { db } from "@/server/db";

vi.mock("next/headers", async () =>
  (await import("../../server/communication/helpers")).enTetesSimules,
);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(viderCommunication);

async function rendre(page: ReactNode | Promise<ReactNode>): Promise<string> {
  const flux = await renderToReadableStream(createElement("main", null, await page));
  await flux.allReady;
  return (await new Response(flux).text()).replaceAll("<!-- -->", "");
}

const ADRESSE = "personne.fictive@example.test";
const NUMERO = "+2250700000000";

const page = () => rendre(PageDesinscriptions({ searchParams: Promise.resolve({}) }));
const desabonnes = async () => {
  for (const data of [{ email: ADRESSE }, { telephone: NUMERO }]) {
    await db.contactCommunication.create({ data: { ...data, desabonneLe: new Date() } });
  }
};

const formulaire = (champs: Record<string, string>) => {
  const donnees = new FormData();
  for (const [nom, valeur] of Object.entries(champs)) donnees.set(nom, valeur);
  return donnees;
};

describe("affichage", () => {
  it("réserve le rétablissement à l’administrateur", () => {
    expect(droitsDesinscriptions(profil())).toEqual({
      voir: false,
      desabonner: false,
      retablir: false,
    });
    expect(droitsDesinscriptions({ ...profil(), communication: true } as never)).toEqual({
      voir: true,
      desabonner: true,
      retablir: false,
    });
  });

  it("présente une adresse ou un numéro", () => {
    expect(contactDe({ email: ADRESSE, telephone: null }).valeur).toBe(ADRESSE);
    const numero = contactDe({ email: null, telephone: NUMERO });
    expect(numero.valeur).toBe(NUMERO);
    expect(numero.lisible).not.toBe(NUMERO);
  });
});

describe("page", () => {
  it("est fermée avant toute lecture à un compte sans droit", async () => {
    await desabonnes();
    await seConnecter(await compte());
    const html = await page();
    expect(html).toContain("Page réservée");
    expect(html).not.toContain(ADRESSE);
  });

  it("dit l’état vide avec la première action", async () => {
    await seConnecter(await habilite());
    const html = await page();
    expect(html).toContain("Aucun contact désabonné");
    expect(html).toContain("Désabonner un contact");
  });

  it("n’offre pas « Rétablir » à un habilité", async () => {
    await desabonnes();
    await seConnecter(await habilite());
    const html = await page();
    expect(html).toContain(ADRESSE);
    expect(html).not.toContain("Confirmer le rétablissement");
  });

  it("ne met aucun contact dans une adresse, une ancre ou un identifiant", async () => {
    await desabonnes();
    await seConnecter(await administrateur());
    const html = await page();
    expect(html).toContain("Confirmer le rétablissement");
    expect(html).toContain('id="retablir-2"');
    // La phrase s’accorde avec « cette adresse » comme avec « ce numéro ».
    expect(html).toContain("Le rétablissement ne vaut que");
    const attributs = html.match(/\b(?:id|href|action|aria-[a-z]+by)="[^"]*"/g) ?? [];
    expect(attributs.join(" ")).not.toMatch(/example\.test|2250700000000/);
  });
});

describe("actions", () => {
  it("désabonne un numéro, puis le rétablit avec un motif sans coordonnée", async () => {
    await seConnecter(await administrateur());
    await expect(
      soumettreDesabonnement({}, formulaire({ contact: "07 00 00 00 00" })),
    ).rejects.toThrow("NEXT_REDIRECT");
    const { telephone } = await db.contactCommunication.findFirstOrThrow();

    const refus = await soumettreRetablissement(
      {},
      formulaire({ contact: telephone!, motif: `Demande de ${ADRESSE}` }),
    );
    expect(refus.erreurs?.motif).toBeDefined();

    await expect(
      soumettreRetablissement(
        {},
        formulaire({ contact: telephone!, motif: "Demande de la personne" }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(await db.contactCommunication.count({ where: { desabonneLe: { not: null } } })).toBe(
      0,
    );
  });

  it("refuse le rétablissement à un habilité", async () => {
    await desabonnes();
    await seConnecter(await habilite());
    const etat = await soumettreRetablissement(
      {},
      formulaire({ contact: ADRESSE, motif: "Demande de la personne" }),
    );
    expect(etat.erreurs).toBeDefined();
    expect(await db.contactCommunication.count({ where: { desabonneLe: { not: null } } })).toBe(
      2,
    );
  });
});
