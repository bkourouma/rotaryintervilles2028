import { describe, expect, it, vi } from "vitest";

import { focaliserPremiereErreur, messageErreur } from "@/components/inscription/commun/champs";

// Faux éléments : l’environnement de test n’a pas de DOM.
const controle = () => ({ matches: () => true, querySelector: () => null, focus: vi.fn() });
const groupe = (coche: unknown, premier: unknown) => ({
  matches: () => false,
  querySelector: (selecteur: string) => (selecteur.includes(":checked") ? coche : premier),
  focus: vi.fn(),
});
const racine = (...invalides: unknown[]) =>
  ({ querySelectorAll: () => invalides }) as unknown as HTMLElement;

describe("messageErreur", () => {
  it("renvoie le premier message ou rien", () => {
    expect(messageErreur({ "payeur.nom": ["A", "B"] }, "payeur.nom")).toBe("A");
    expect(messageErreur({}, "payeur.nom")).toBeUndefined();
  });
});

describe("focaliserPremiereErreur", () => {
  it("vise le premier champ en erreur", () => {
    const [premier, second] = [controle(), controle()];
    focaliserPremiereErreur(racine(premier, second));
    expect(premier.focus).toHaveBeenCalledOnce();
    expect(second.focus).not.toHaveBeenCalled();
  });

  it("vise le choix coché d’un groupe, sinon son premier contrôle", () => {
    const coche = controle();
    const premier = controle();
    focaliserPremiereErreur(racine(groupe(coche, premier)));
    expect(coche.focus).toHaveBeenCalledOnce();
    focaliserPremiereErreur(racine(groupe(null, premier)));
    expect(premier.focus).toHaveBeenCalledOnce();
  });

  it("passe un groupe sans contrôle actif et accepte l’absence de racine", () => {
    const suivant = controle();
    focaliserPremiereErreur(racine(groupe(null, null), suivant));
    expect(suivant.focus).toHaveBeenCalledOnce();
    expect(() => focaliserPremiereErreur(null)).not.toThrow();
  });
});
