// Rendu des deux pages « Envois » sur une base d’essai, avec des comptes de droits différents.
import {
  administrateur,
  compte,
  seConnecter,
  viderCommunication,
} from "../../server/communication/helpers";

import { createElement, type ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import PageEnvoi from "@/app/admin/(espace)/communication/[id]/page";
import PageEnvois from "@/app/admin/(espace)/communication/page";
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

const accueil = () => rendre(PageEnvois({ searchParams: Promise.resolve({}) }));
const fiche = (id: string, parametres = {}) =>
  rendre(
    PageEnvoi({ params: Promise.resolve({ id }), searchParams: Promise.resolve(parametres) }),
  );

async function envoiTermine(auteurId: string) {
  return db.campagne.create({
    data: {
      nom: "Envoi fictif",
      canal: "EMAIL",
      categorie: "PRATIQUE",
      typeCible: "COMITE",
      filtres: { type: "COMITE", selection: "TOUS" },
      corps: "Bonjour {{prenom}}",
      objet: "Objet fictif",
      statut: "TERMINEE",
      auteurId,
      lanceeLe: new Date(),
      termineeLe: new Date(),
      destinataires: {
        create: [
          {
            cle: "a",
            nomAffiche: "Destinataire Fictif",
            email: "destinataire@example.test",
            statut: "ECHEC",
            variables: {},
          },
        ],
      },
    },
  });
}

describe("pages des envois", () => {
  it("montre à l’administrateur les commandes et les destinataires", async () => {
    const auteur = await administrateur();
    const { id } = await envoiTermine(auteur.id);
    await seConnecter(auteur);

    const liste = await accueil();
    expect(liste).toContain("Envoi fictif");
    expect(liste).toContain("Nouveau message");
    expect(liste).toContain("Réglages");

    const detail = await fiche(id);
    expect(detail).toContain("destinataire@example.test");
    expect(detail).toContain("Reprendre les échecs");
    expect(detail).toContain(`/api/communication/export?campagneId=${id}`);
    expect(detail).not.toContain("Confirmer l’annulation");
  });

  it("ne montre à un membre que les nombres", async () => {
    const auteur = await administrateur();
    const { id } = await envoiTermine(auteur.id);
    await seConnecter(await compte());

    const liste = await accueil();
    expect(liste).toContain("Envoi fictif");
    expect(liste).not.toContain("Nouveau message");
    expect(liste).not.toContain("Désinscriptions");

    const detail = await fiche(id);
    expect(detail).toContain("Échecs");
    expect(detail).not.toContain("destinataire@example.test");
    expect(detail).not.toContain("Reprendre les échecs");
    expect(detail).not.toContain("/api/communication/export");
  });

  it("dit l’état vide et l’envoi introuvable", async () => {
    await seConnecter(await administrateur());
    expect(await accueil()).toContain("Aucun envoi pour l’instant");
    expect(await fiche("inconnu")).toContain("Envoi introuvable");
  });
});
