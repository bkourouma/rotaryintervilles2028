import { describe, expect, it } from "vitest";
import { formatFCFA, formatNombre } from "@/lib/format";

describe("formatNombre", () => {
  it.each([
    [0, "0"],
    [999, "999"],
    [1000, "1\u202F000"],
    [25000, "25\u202F000"],
    [40000, "40\u202F000"],
    [70000, "70\u202F000"],
    [200000, "200\u202F000"],
    [1234567, "1\u202F234\u202F567"],
    [-1000, "-1\u202F000"],
  ])("formate %d en %j", (entree, attendu) => {
    expect(formatNombre(entree)).toBe(attendu);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, 1.5])(
    "lève une RangeError pour %s",
    (entree) => {
      expect(() => formatNombre(entree)).toThrow(RangeError);
    },
  );
});

describe("formatFCFA", () => {
  it("ajoute l'unité avec une espace insécable", () => {
    expect(formatFCFA(70000)).toBe("70\u202F000\u00A0FCFA");
  });

  it("formate zéro et les petits montants", () => {
    expect(formatFCFA(0)).toBe("0\u00A0FCFA");
    expect(formatFCFA(999)).toBe("999\u00A0FCFA");
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, 1.5])(
    "lève une RangeError pour %s",
    (entree) => {
      expect(() => formatFCFA(entree)).toThrow(RangeError);
    },
  );
});
