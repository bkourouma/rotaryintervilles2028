import { describe, expect, it } from "vitest";

import { repriseAttendue, retenirReprise } from "@/components/admin/projet/fiche/reprise";

describe("reprise du focus après une action", () => {
  it("attend que la liste ait changé, puis ne rend le geste qu’une fois", () => {
    retenirReprise("a1", "#cocher-1", "avant", 0);
    expect(repriseAttendue("a1", "avant", 100)).toBeNull();
    expect(repriseAttendue("a1", "apres", 200)).toBe("#cocher-1");
    expect(repriseAttendue("a1", "apres", 300)).toBeNull();
  });

  it("oublie un geste trop ancien et ne mélange pas les activités", () => {
    retenirReprise("a2", "#cocher-2", "avant", 0);
    expect(repriseAttendue("a3", "apres", 100)).toBeNull();
    expect(repriseAttendue("a2", "apres", 20_000)).toBeNull();
  });
});
