import { describe, expect, it } from "vitest";

import { celluleCsv, telephoneCsv } from "@/server/admin/csv";
import { personneCorrespond } from "@/server/admin/recherche";

describe("export d'un numéro étranger", () => {
  it.each([
    ["+10000000000", "(+1) 0000000000"],
    ["+33600000000", "(+33) 600000000"],
    ["+99900000000", "(+999) 00000000"],
    ["+2250700000000", "(+225) 07 00 00 00 00"],
  ])("écrit %s en texte, sans début de formule", (numero, attendu) => {
    expect(telephoneCsv(numero)).toBe(attendu);
    expect(celluleCsv(telephoneCsv(numero))).toBe(`"${attendu}"`);
  });

  it("neutralise toujours une valeur inattendue", () => {
    expect(celluleCsv(telephoneCsv("=1+1"))).toBe(`"'=1+1"`);
  });
});

describe("recherche par numéro étranger", () => {
  const personne = {
    nom: "Essai",
    prenoms: "Fictif",
    email: "essai@example.test",
    telephone: "+33600000000",
  };

  it.each(["+33 6 00 00 00 00", "0033600000000", "33600000000", "600 000"])(
    "trouve le numéro avec « %s »",
    (recherche) => {
      expect(personneCorrespond(personne, recherche)).toBe(true);
    },
  );

  it("ne trouve pas un autre numéro", () => {
    expect(personneCorrespond(personne, "+44 6 00 00 00 00")).toBe(false);
  });
});
