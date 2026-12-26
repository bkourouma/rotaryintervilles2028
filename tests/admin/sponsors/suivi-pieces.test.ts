// Pièces jointes : adresses, identifiants uniques, commandes selon les droits.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import {
  ancrePieces,
  estIdentifiantPiece,
  relaisEnvoi,
  routeEnvoi,
} from "@/components/admin/sponsors/pieces/logique";
import { PiecesSponsor } from "@/components/admin/sponsors/pieces/PiecesSponsor";

vi.mock("@/components/admin/sponsors/pieces/actions", () => ({
  confirmerPiece: async () => {},
  retirerPiece: async () => ({}),
}));

const piece = (id: string, retirable: boolean) => ({
  id,
  nomOrigine: "piece-fictive.pdf",
  typeMime: "application/pdf",
  tailleOctets: 2048,
  deposeePar: "Compte d’essai",
  deposeeLe: "2027-03-01T10:00:00.000Z",
  retirable,
});

const rendre = (
  cible: { versementId: string } | { contrepartieId: string },
  id: string,
  modifiable = true,
) =>
  renderToStaticMarkup(
    createElement(PiecesSponsor, {
      entrepriseId: "ent1",
      cible,
      pieces: [piece(id, modifiable)],
      modifiable,
      titre: "versementId" in cible ? "Justificatifs" : "Preuves",
    }),
  );

describe("adresses", () => {
  it("vise la route du contrat avec JavaScript et le relais sans", () => {
    const cible = { versementId: "v1" };
    expect(routeEnvoi(cible)).toBe("/api/sponsors/pieces?versementId=v1");
    expect(relaisEnvoi("ent1", cible)).toBe(
      "/admin/sponsors/entreprises/ent1/pieces-envoi?versementId=v1",
    );
    expect(ancrePieces({ contrepartieId: "v1" })).not.toBe(ancrePieces(cible));
    expect(estIdentifiantPiece("..")).toBe(false);
  });
});

describe("bloc des pièces", () => {
  it("garde des identifiants uniques quand plusieurs blocs se suivent", () => {
    const html = rendre({ versementId: "v1" }, "p1") + rendre({ contrepartieId: "c1" }, "p2");
    // Chaque rendu isolé repart de zéro pour `useId` : seuls nos identifiants comptent ici.
    const ids = [...html.matchAll(/ id="((?:pieces|piece)-[^"]+)"/g)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(4);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("n’offre ni envoi ni retrait sans droit, le téléchargement reste", () => {
    const html = rendre({ versementId: "v1" }, "p1", false);
    expect(html).toContain('href="/api/sponsors/pieces/p1"');
    expect(html).not.toContain("<form");
    expect(html).not.toContain("Retirer");
  });

  it("offre l’envoi et le retrait quand c’est permis, avec l’avertissement", () => {
    const html = rendre({ versementId: "v1" }, "p1");
    expect(html).toContain("pieces-envoi?versementId=v1");
    expect(html).toContain("Retirer");
    expect(html).toContain("troisième");
  });
});
