import { describe, expect, it } from "vitest";

import {
  autresStatutsJalon,
  champDeLErreur,
  grouperParJalon,
  lireCalendrierJalon,
  precisionConnue,
  texteRattachees,
  lireSaisieJalon,
} from "@/components/admin/projet/jalons/saisies";
import { creationJalonSchema, modificationJalonSchema } from "@/server/projet/validation/jalons";

function formulaire(precision: string): FormData {
  const f = new FormData();
  f.set("precision", precision);
  f.set("jour", "2027-03-01");
  f.set("mois", "2027-11");
  f.set("periode", "J+15");
  return f;
}

describe("échéance d’un jalon", () => {
  it("ne garde que le champ de la précision choisie", () => {
    expect(lireCalendrierJalon(formulaire("JOUR"))).toEqual({
      precision: "JOUR",
      echeance: "2027-03-01",
    });
    expect(lireCalendrierJalon(formulaire("MOIS"))).toEqual({
      precision: "MOIS",
      echeance: "2027-11",
    });
    expect(lireCalendrierJalon(formulaire("SANS_DATE"))).toEqual({
      precision: "SANS_DATE",
      periode: "J+15",
    });
    expect(precisionConnue("xx")).toBe("JOUR");
  });

  it("produit une entrée que le moteur accepte", () => {
    const f = formulaire("MOIS");
    f.set("titre", "Étape d’essai");
    f.set("description", "");
    f.set("commission", "");
    expect(creationJalonSchema.safeParse(lireSaisieJalon(f)).success).toBe(true);
    expect(
      modificationJalonSchema.parse({ id: "jalon1", ...lireSaisieJalon(f) }).commission,
    ).toBeNull();
  });

  it("range les erreurs sous le bon champ", () => {
    expect(champDeLErreur("calendrier.echeance", "MOIS")).toBe("mois");
    expect(champDeLErreur("calendrier.echeance", "JOUR")).toBe("jour");
    expect(champDeLErreur("calendrier.periode", "SANS_DATE")).toBe("periode");
    expect(champDeLErreur("_global", "JOUR")).toBeNull();
  });
});

describe("affichage des jalons", () => {
  it("regroupe les activités par jalon", () => {
    const base = { titre: "Essai", statut: "A_FAIRE" as const };
    const groupes = grouperParJalon([
      { ...base, id: "1", jalonId: "j" },
      { ...base, id: "2", jalonId: null },
      { ...base, id: "3", jalonId: "j" },
    ]);
    expect(groupes.get("j")?.map((a) => a.id)).toEqual(["1", "3"]);
    expect(groupes.size).toBe(1);
  });

  it("compte aussi les activités que le compte ne voit pas", () => {
    expect(texteRattachees(0, 0)).toBe("Aucune activité rattachée.");
    expect(texteRattachees(1, 1)).toBe("1\u00A0activité rattachée.");
    expect(texteRattachees(3, 1)).toBe(
      "3\u00A0activités rattachées, dont 2 que votre compte ne voit pas.",
    );
  });

  it("propose les autres statuts", () => {
    expect(autresStatutsJalon("ATTEINT")).toEqual(["A_VENIR", "ANNULE"]);
  });
});
