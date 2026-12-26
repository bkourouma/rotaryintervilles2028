// Écran « Réglages » : comptes proposés, page et actions.
import {
  administrateur,
  compte,
  habilite,
  seConnecter,
  viderCommunication,
} from "../../server/communication/helpers";

import { createElement, type ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import PageReglages from "@/app/admin/(espace)/communication/reglages/page";
import {
  soumettreHabilitation,
  soumettreRetrait,
} from "@/components/admin/communication/reglages/actions";
import { comptesAHabiliter } from "@/components/admin/communication/reglages/affichage";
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

const formulaire = (compteId: string) => {
  const donnees = new FormData();
  donnees.set("compteId", compteId);
  return donnees;
};

describe("réglages des envois", () => {
  it("ne propose ni administrateur, ni compte désactivé, ni compte déjà habilité", () => {
    const comptes = [
      { id: "a", role: "ADMINISTRATEUR", actif: true },
      { id: "b", role: "MEMBRE", actif: false },
      { id: "c", role: "MEMBRE", actif: true },
      { id: "d", role: "MEMBRE", actif: true },
    ];
    expect(comptesAHabiliter(comptes as never, [{ id: "c" }]).map((c) => c.id)).toEqual(["d"]);
  });

  it("est fermé même à un habilité", async () => {
    await seConnecter(await habilite());
    const html = await rendre(PageReglages());
    expect(html).toContain("Page réservée aux administrateurs");
    expect(html).not.toContain("@example.test");
  });

  it("accorde puis retire l’habilitation", async () => {
    const { id } = await compte({ nom: "Candidat Fictif" });
    await seConnecter(await administrateur());
    expect(await rendre(PageReglages())).toContain("Candidat Fictif");

    await expect(soumettreHabilitation({}, formulaire(id))).rejects.toThrow("NEXT_REDIRECT");
    const html = await rendre(PageReglages());
    expect(html).toContain("Confirmer le retrait");
    expect(html).toContain("Aucun compte à habiliter");

    await expect(soumettreRetrait({}, formulaire(id))).rejects.toThrow("NEXT_REDIRECT");
    expect(await db.compteComite.count({ where: { communication: true } })).toBe(0);
  });

  it("dit le refus d’un compte introuvable", async () => {
    await seConnecter(await administrateur());
    const etat = await soumettreHabilitation({}, formulaire(""));
    expect(etat.erreurs).toBeDefined();
  });
});
