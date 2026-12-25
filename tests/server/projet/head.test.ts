import {
  activite,
  document,
  pieceJointe,
  responsable,
  seConnecter,
  seDeconnecter,
  viderDocuments,
} from "../documents/helpers";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as routeDocument from "@/app/api/documents/[id]/route";
import * as routePiece from "@/app/api/projet/pieces-jointes/[id]/route";
import { db } from "@/server/db";
import { definirStockage, obtenirStockage } from "@/server/projet/stockage";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const stockageInitial = obtenirStockage();
const lire = vi.fn(async () => null);

beforeEach(async () => {
  await viderDocuments();
  lire.mockClear();
  definirStockage({ ...stockageInitial, lire });
});
afterEach(() => definirStockage(stockageInitial));

async function semer() {
  const compte = await responsable("transport");
  const { id: documentId } = await document({ auteurId: compte.id, commission: "transport" });
  const { id: activiteId } = await activite({ auteurId: compte.id });
  const { id: pieceId } = await pieceJointe({ auteurId: compte.id, activiteId });
  return { compte, documentId, pieceId };
}

describe.each([
  ["document", routeDocument, "documentId"],
  ["pièce jointe", routePiece, "pieceId"],
] as const)("HEAD sur le téléchargement : %s", (_, route, cle) => {
  it("répond 405 sans lire le fichier ni journaliser, avec ou sans session", async () => {
    const semis = await semer();
    const [journalDocuments, journalAudit] = [
      await db.journalDocument.count(),
      await db.journalAudit.count(),
    ];

    for (const session of [() => seConnecter(semis.compte), async () => seDeconnecter()]) {
      await session();
      // Next appellerait GET si la route ne déclarait pas HEAD.
      const reponse = route.HEAD();
      expect(reponse.status).toBe(405);
      expect(reponse.headers.get("allow")).toBe("GET");
      expect(reponse.body).toBeNull();
    }
    expect(lire).not.toHaveBeenCalled();
    expect(await db.journalDocument.count()).toBe(journalDocuments);
    expect(await db.journalAudit.count()).toBe(journalAudit);
  });

  // Témoin : le même objet, demandé en GET, atteint bien le stockage.
  it("laisse GET lire le fichier", async () => {
    const semis = await semer();
    await seConnecter(semis.compte);
    await route.GET(new Request("http://localhost/x"), {
      params: Promise.resolve({ id: semis[cle] }),
    });
    expect(lire).toHaveBeenCalledOnce();
  });
});
