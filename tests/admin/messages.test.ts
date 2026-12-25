import { describe, expect, it } from "vitest";

import { estLong, lienReponse } from "@/components/admin/messages/reponse";

describe("réponse à un message", () => {
  it("préremplit et encode l’objet sans laisser injecter de paramètre", () => {
    expect(lienReponse("a.b@exemple.test", "Re : Tarifs & hôtel ?\nbcc=x")).toBe(
      "mailto:a.b@exemple.test?subject=Re%20%3A%20Tarifs%20%26%20h%C3%B4tel%20%3F%0Abcc%3Dx",
    );
    expect(lienReponse("a?cc=x@exemple.test", "Re")).toBe(
      "mailto:a%3Fcc%3Dx@exemple.test?subject=Re",
    );
  });
});

describe("repli des textes longs", () => {
  it("laisse les messages courts entiers", () => {
    expect(estLong("Bonjour, à bientôt.")).toBe(false);
    expect(estLong("a".repeat(390))).toBe(false);
    expect(estLong("un\ndeux\ntrois\nquatre\ncinq\nsix")).toBe(false);
  });

  it("replie au-delà d’environ six lignes", () => {
    expect(estLong("a".repeat(391))).toBe(true);
    expect(estLong("un\n".repeat(7))).toBe(true);
  });
});
