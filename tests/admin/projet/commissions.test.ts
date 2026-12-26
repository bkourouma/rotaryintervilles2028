import { describe, expect, it } from "vitest";

import {
  comptesAjoutables,
  nombreApprobateurs,
  partagerTresorerie,
  texteCommissionVide,
  texteResponsables,
} from "@/components/admin/projet/commissions/affichage";
import type { CompteProjet } from "@/server/projet/appartenances";

const compte = (id: string, surcharges: Partial<CompteProjet> = {}): CompteProjet => ({
  id,
  nom: `Compte ${id}`,
  email: `${id}@example.test`,
  role: "MEMBRE",
  actif: true,
  tresorerie: false,
  appartenances: [],
  ...surcharges,
});

describe("commissions", () => {
  it("nomme les responsables, ou dit pourquoi on ne les voit pas", () => {
    expect(texteResponsables(null)).toContain("visibles");
    expect(texteResponsables([])).toBe("Aucun responsable désigné.");
    expect(
      texteResponsables([
        { compteId: "a", nom: "Fictif A", role: "RESPONSABLE" },
        { compteId: "b", nom: "Fictif B", role: "MEMBRE" },
      ]),
    ).toBe("Responsable\u00A0: Fictif A");
  });

  it("ne propose d’ajouter que les comptes en service absents de la commission", () => {
    const comptes = [
      compte("a"),
      compte("b", { actif: false }),
      compte("c", { appartenances: [{ commission: "transport", role: "MEMBRE" }] }),
    ];
    expect(comptesAjoutables(comptes, "transport").map((c) => c.id)).toEqual(["a"]);
  });

  it("garde un habilité désactivé pour le retirer, sans pouvoir en habiliter un", () => {
    const comptes = [
      compte("a", { actif: false, tresorerie: true }),
      compte("b", { actif: false }),
      compte("c"),
      compte("d", { role: "ADMINISTRATEUR" }),
    ];
    const { habilites, accordables } = partagerTresorerie(comptes);
    expect(habilites.map((c) => c.id)).toEqual(["a"]);
    expect(accordables.map((c) => c.id)).toEqual(["c", "d"]);
    expect(nombreApprobateurs(comptes)).toBe(1);
  });
});

it("dit une commission vide en une phrase, sans rien affirmer des membres invisibles", () => {
  expect(texteCommissionVide([], 0)).toBe(
    "Aucun responsable, aucun membre, aucune activité.",
  );
  expect(texteCommissionVide(null, 0)).toBe("Aucune activité.");
  expect(texteCommissionVide([], 2)).toBeNull();
  expect(
    texteCommissionVide([{ role: "MEMBRE" }] as Parameters<typeof texteCommissionVide>[0], 0),
  ).toBeNull();
});
