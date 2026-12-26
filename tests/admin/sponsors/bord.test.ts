// Logique d’affichage du tableau de bord, de « À faire » et de l’ordre public. Données fictives.
import { describe, expect, it } from "vitest";

import {
  deplacer,
  empreinteOrdre,
  etatSponsorConfirme,
  fusionnerActivites,
  libelleGenres,
  libellePourcentage,
  preparerOrdre,
  separerContreparties,
  separerRelances,
} from "@/components/admin/sponsors/bord/logique";

const relance = (id: string, relanceLe: string, porteur: string | null, nom = "Société Fictive") => ({
  id,
  relanceLe,
  porteur: porteur ? { id: porteur } : null,
  entreprise: { raisonSociale: nom },
});

describe("tri de « À faire »", () => {
  it("sépare mes relances des autres, la plus ancienne d’abord, puis par nom", () => {
    const { miennes, autres } = separerRelances(
      [
        relance("c", "2026-03-02", "moi"),
        relance("b", "2026-03-01", "moi", "Société Fictive n° 2"),
        relance("a", "2026-03-01", "moi", "Société Fictive n° 1"),
        relance("e", "2026-02-01", null),
        relance("d", "2026-01-01", "autre"),
      ],
      "moi",
    );
    expect(miennes.map(({ id }) => id)).toEqual(["a", "b", "c"]);
    expect(autres.map(({ id }) => id)).toEqual(["d", "e"]);
  });

  it("classe de même les contreparties d’après leur responsable", () => {
    const ligne = (id: string, echeance: string, responsable: string | null) => ({
      id,
      echeance,
      responsable: responsable ? { id: responsable } : null,
      entreprise: { raisonSociale: "Société Fictive" },
    });
    const { miennes, autres } = separerContreparties(
      [ligne("a", "2026-02-01", null), ligne("b", "2026-03-01", "moi")],
      "moi",
    );
    expect(miennes.map(({ id }) => id)).toEqual(["b"]);
    expect(autres.map(({ id }) => id)).toEqual(["a"]);
  });
});

describe("ordre d’affichage", () => {
  const ids = ["a", "b", "c"];
  const groupes = [
    { sponsors: ids.map((entrepriseId) => ({ entrepriseId })) },
    { sponsors: [{ entrepriseId: "z" }] },
  ];

  it("monte et descend d’un rang, et pas au-delà des bords", () => {
    expect(deplacer(ids, "b", "monter")).toEqual(["b", "a", "c"]);
    expect(deplacer(ids, "b", "descendre")).toEqual(["a", "c", "b"]);
    expect(deplacer(ids, "a", "monter")).toBeNull();
    expect(deplacer(ids, "c", "descendre")).toBeNull();
    expect(deplacer(ids, "x", "monter")).toBeNull();
  });

  it("rend tout le format, et refuse si la liste a changé depuis l’affichage", () => {
    expect(preparerOrdre(groupes, "c", "monter", empreinteOrdre(ids))).toEqual(["a", "c", "b"]);
    expect(preparerOrdre(groupes, "c", "monter", empreinteOrdre(["b", "a", "c"]))).toBeNull();
    expect(preparerOrdre(groupes, "x", "monter", "")).toBeNull();
  });
});

describe("états", () => {
  it("ne dit jamais visible un sponsor retiré ou sans logo", () => {
    expect(etatSponsorConfirme({ logo: {}, masquee: false })).toBe("visible");
    expect(etatSponsorConfirme({ logo: {}, masquee: true })).toBe("retire");
    expect(etatSponsorConfirme({ logo: null, masquee: false })).toBe("sans-logo");
    expect(etatSponsorConfirme({ logo: null, masquee: true })).not.toBe("visible");
  });

  it("dit l’absence d’objectif plutôt qu’un zéro", () => {
    expect(libellePourcentage(null)).toBe("Aucun objectif n’est fixé.");
    expect(libellePourcentage(0)).toContain("0\u00A0%");
  });
});

describe("activité récente", () => {
  const ligne = (genre: "ECHANGE" | "ETAPE", auteur: string, id: string, le: string) => ({
    genre,
    auteur,
    le,
    entreprise: { id, raisonSociale: `Société Fictive ${id}` },
  });

  it("réunit un même auteur sur une même entreprise, à la date la plus récente", () => {
    const lignes = fusionnerActivites([
      ligne("ECHANGE", "Compte A", "1", "2027-06-05"),
      ligne("ECHANGE", "Compte B", "1", "2027-06-04"),
      ligne("ETAPE", "Compte A", "1", "2027-06-03"),
      ligne("ECHANGE", "Compte A", "1", "2027-06-02"),
    ]);
    expect(lignes.map(({ auteur, le }) => [auteur, le])).toEqual([
      ["Compte A", "2027-06-05"],
      ["Compte B", "2027-06-04"],
    ]);
    expect(libelleGenres(lignes[0].genres)).toBe("Échange noté (2\u00A0fois), étape enregistrée");
  });

  it("s’arrête à cinq lignes", () => {
    const lignes = ["1", "2", "3", "4", "5", "6"].map((id) =>
      ligne("ECHANGE", "Compte A", id, "2027-06-01"),
    );
    expect(fusionnerActivites(lignes)).toHaveLength(5);
  });
});
