import { describe, expect, it } from "vitest";

import {
  peutListerIncomplets,
  peutMasquerProfil,
  peutModifierProfil,
  peutOrdonnerProfils,
  peutVoirAnnuaire,
  type CompteAgissant,
} from "@/server/profils/droits";

const compte = (surcharges: Partial<CompteAgissant> = {}): CompteAgissant => ({
  id: "compte-fictif",
  role: "MEMBRE",
  actif: true,
  ...surcharges,
});
const membre = compte();
const admin = compte({ id: "admin-fictif", role: "ADMINISTRATEUR" });

describe("droits sur les profils", () => {
  it("laisse chacun modifier le sien, et l'administrateur tous", () => {
    expect(peutModifierProfil(membre, membre.id)).toBe(true);
    expect(peutModifierProfil(membre, "autre-compte")).toBe(false);
    expect(peutModifierProfil(membre, admin.id)).toBe(false);
    expect(peutModifierProfil(admin, membre.id)).toBe(true);
  });

  it.each([
    ["masquer", peutMasquerProfil],
    ["ordonner", peutOrdonnerProfils],
    ["lister les incomplets", peutListerIncomplets],
  ])("réserve à l'administrateur : %s", (_nom, regle) => {
    expect(regle(admin)).toBe(true);
    expect(regle(membre)).toBe(false);
  });

  it("ouvre l'annuaire à tout compte actif", () => {
    expect(peutVoirAnnuaire(membre)).toBe(true);
    expect(peutVoirAnnuaire(admin)).toBe(true);
  });

  it("n'accorde rien à un compte désactivé, même sur son propre profil", () => {
    for (const eteint of [compte({ actif: false }), { ...admin, actif: false }]) {
      expect(peutModifierProfil(eteint, eteint.id)).toBe(false);
      for (const regle of [
        peutMasquerProfil,
        peutOrdonnerProfils,
        peutListerIncomplets,
        peutVoirAnnuaire,
      ]) {
        expect(regle(eteint)).toBe(false);
      }
    }
  });
});
