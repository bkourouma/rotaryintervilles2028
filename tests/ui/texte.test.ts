import { isValidElement, type ReactElement, type ReactNode } from "react";
import { describe, expect, it } from "vitest";

import { relierMessages } from "@/components/ui/MessageChamp";
import { espacer, typographier } from "@/components/ui/Texte.typo";

// Aplatit le rendu en texte, les exposants entre crochets.
function lire(noeud: ReactNode): string {
  if (Array.isArray(noeud)) return noeud.map(lire).join("");
  if (isValidElement(noeud)) {
    const { type, props } = noeud as ReactElement<{ children?: ReactNode }>;
    const contenu = lire(props.children);
    return type === "sup" ? `[${contenu}]` : contenu;
  }
  return typeof noeud === "string" ? noeud : "";
}

describe("espacer", () => {
  it("pose les espaces insécables", () => {
    expect(espacer("« Cité » : 70\u202F000 FCFA")).toBe(
      "«\u00A0Cité\u00A0»\u00A0: 70\u00A0000\u00A0FCFA",
    );
  });

  it("met une espace fine devant les points doubles", () => {
    expect(espacer("Qui ? Vous !")).toBe("Qui\u202F? Vous\u202F!");
  });
});

describe("typographier", () => {
  it("met l’ordinal en exposant", () => {
    expect(lire(typographier("45e Réunion"))).toBe("45[e] Réunion");
  });

  it("laisse les mots intacts", () => {
    expect(lire(typographier("2 etapes"))).toBe("2\u00A0etapes");
  });

  it("rend tel quel ce qui n’est pas un texte", () => {
    const liste = ["45e", "46e"];
    expect(typographier(liste)).toBe(liste);
    expect(typographier(45)).toBe(45);
  });
});

describe("relierMessages", () => {
  it("ne relie rien sans aide ni erreur", () => {
    expect(relierMessages("nom", undefined, undefined)).toEqual({
      idAide: undefined,
      idErreur: undefined,
      decritPar: undefined,
      invalide: undefined,
    });
  });

  it("annonce l’erreur avant l’aide et les autres descriptions", () => {
    expect(relierMessages("nom", "Aide", "Erreur", "autre")).toEqual({
      idAide: "nom-aide",
      idErreur: "nom-erreur",
      decritPar: "nom-erreur nom-aide autre",
      invalide: true,
    });
  });
});
