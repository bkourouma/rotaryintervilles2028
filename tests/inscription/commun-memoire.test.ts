import { afterEach, describe, expect, it, vi } from "vitest";

import {
  type DossierMemorise,
  lireDossierCree,
  lireDossierMemorise,
  memoriserCreation,
  memoriserDossier,
  oublierCreation,
  oublierDossier,
} from "@/components/inscription/commun/memoire";

const dossier: DossierMemorise = {
  genre: "dossier",
  reference: "DAL-TEST2345",
  email: "testeur@example.test",
  montantFcfa: 70_000,
  statut: "EN_ATTENTE_PAIEMENT",
};

function installer(initial?: string) {
  const valeurs = new Map<string, string>();
  if (initial !== undefined) valeurs.set("daloa2028.dossier", initial);
  vi.stubGlobal("sessionStorage", {
    getItem: (cle: string) => valeurs.get(cle) ?? null,
    setItem: (cle: string, valeur: string) => void valeurs.set(cle, valeur),
    removeItem: (cle: string) => void valeurs.delete(cle),
  });
  return valeurs;
}

afterEach(() => {
  vi.unstubAllGlobals();
  delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
});

describe("mémoire du dossier", () => {
  it("garde, relit et oublie", () => {
    installer();
    expect(lireDossierMemorise()).toBeNull();
    memoriserDossier(dossier);
    expect(lireDossierMemorise()).toEqual(dossier);
    oublierDossier();
    expect(lireDossierMemorise()).toBeNull();
  });

  it("n’enregistre que les champs prévus", () => {
    const valeurs = installer();
    memoriserDossier({ ...dossier, nom: "Exemple" } as DossierMemorise);
    expect(JSON.parse(valeurs.get("daloa2028.dossier")!)).toEqual(dossier);
  });

  it.each([
    ["JSON cassé", "{"],
    ["null", "null"],
    ["texte", '"x"'],
    ["genre inconnu", JSON.stringify({ ...dossier, genre: "autre" })],
    ["référence vide", JSON.stringify({ ...dossier, reference: "" })],
    ["e-mail absent", JSON.stringify({ ...dossier, email: undefined })],
    ["montant en texte", JSON.stringify({ ...dossier, montantFcfa: "70000" })],
    ["montant négatif", JSON.stringify({ ...dossier, montantFcfa: -1 })],
    ["statut inconnu", JSON.stringify({ ...dossier, statut: "REGLE" })],
  ])("ignore un contenu corrompu : %s", (_cas, brut) => {
    installer(brut);
    expect(lireDossierMemorise()).toBeNull();
  });

  it("reste muet sans stockage", () => {
    vi.stubGlobal("sessionStorage", undefined);
    expect(() => memoriserDossier(dossier)).not.toThrow();
    expect(lireDossierMemorise()).toBeNull();
    expect(() => oublierDossier()).not.toThrow();
  });

  it("reste muet quand le stockage est interdit", () => {
    Object.defineProperty(globalThis, "sessionStorage", {
      configurable: true,
      get() {
        throw new Error("SecurityError");
      },
    });
    expect(() => memoriserDossier(dossier)).not.toThrow();
    expect(lireDossierMemorise()).toBeNull();
    expect(() => oublierDossier()).not.toThrow();
  });

  it("reste muet quand chaque opération échoue", () => {
    const refuser = () => {
      throw new Error("QuotaExceededError");
    };
    vi.stubGlobal("sessionStorage", { getItem: refuser, setItem: refuser, removeItem: refuser });
    expect(() => memoriserDossier(dossier)).not.toThrow();
    expect(lireDossierMemorise()).toBeNull();
    expect(() => oublierDossier()).not.toThrow();
  });
});

describe("dossier créé ou consulté", () => {
  const autre: DossierMemorise = { ...dossier, reference: "DAL-AUTRE234", montantFcfa: 25_000 };
  const club: DossierMemorise = { ...dossier, genre: "club", reference: "CLB-TEST2345" };

  it("reprend un dossier créé, pas un dossier consulté", () => {
    installer();
    memoriserDossier(dossier);
    expect(lireDossierCree("dossier")).toBeNull();
    memoriserCreation(dossier);
    expect(lireDossierCree("dossier")).toEqual(dossier);
    expect(lireDossierMemorise()).toEqual(dossier);
  });

  it("payer ou déclarer un dossier consulté ne le rend pas « créé »", () => {
    installer();
    memoriserDossier(dossier);
    memoriserDossier({ ...dossier, statut: "PAIEMENT_A_VERIFIER" });
    memoriserDossier({ ...dossier, statut: "PAYE" });
    expect(lireDossierCree("dossier")).toBeNull();
    expect(lireDossierMemorise()?.statut).toBe("PAYE");
  });

  it("payer un dossier créé garde sa marque et suit son statut", () => {
    installer();
    memoriserCreation(dossier);
    memoriserDossier({ ...dossier, statut: "PAYE" });
    expect(lireDossierCree("dossier")).toEqual({ ...dossier, statut: "PAYE" });
  });

  it("consulter ou payer un autre dossier laisse intact celui qui a été créé", () => {
    installer();
    memoriserCreation(dossier);
    memoriserDossier({ ...autre, statut: "PAYE" });
    expect(lireDossierCree("dossier")).toEqual(dossier);
    expect(lireDossierMemorise()?.reference).toBe(autre.reference);
    oublierDossier();
    expect(lireDossierCree("dossier")).toEqual(dossier);
  });

  it("tient à part le dossier et le club", () => {
    installer();
    memoriserCreation(dossier);
    memoriserCreation(club);
    expect(lireDossierCree("dossier")).toEqual(dossier);
    expect(lireDossierCree("club")).toEqual(club);
    oublierCreation("dossier");
    expect(lireDossierCree("dossier")).toBeNull();
    expect(lireDossierCree("club")).toEqual(club);
    expect(lireDossierMemorise()).toEqual(club);
    oublierCreation("club");
    expect(lireDossierMemorise()).toBeNull();
  });
});
