import { describe, expect, it } from "vitest";

import {
  COTISATION_CLUB_FCFA,
  tarifDeFormule,
  totalParticipants,
} from "@/server/tarifs";

describe("tarifs", () => {
  it("calcule un total individuel", () => {
    expect(totalParticipants([{ formule: "PACK_GALA" }])).toBe(70_000);
  });

  it("calcule un groupe mixte", () => {
    expect(
      totalParticipants([
        { formule: "PACK_GALA" },
        { formule: "PACK_DEJEUNERS" },
        { formule: "SIMPLE" },
        { formule: "ROTARACT" },
      ]),
    ).toBe(160_000);
  });

  it("expose la cotisation de club et refuse un code inconnu", () => {
    expect(COTISATION_CLUB_FCFA).toBe(200_000);
    expect(() => tarifDeFormule("INCONNU" as never)).toThrow(RangeError);
  });
});
