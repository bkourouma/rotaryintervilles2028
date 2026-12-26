import { describe, expect, it } from "vitest";

import {
  depassementFcfa,
  largeurBarre,
  libelleExecution,
  messageApprobateurs,
  separerCommissions,
  tauxExecution,
} from "@/components/admin/finances/budget/calculs";
import {
  modeleImportCsv,
  refusCsv,
  TAILLE_MAX_IMPORT,
  trierErreursImport,
} from "@/components/admin/finances/budget/importation";
import { lireCsv } from "@/server/projet/budget/csv";

const montants = (prevuFcfa: number, engageFcfa: number, payeFcfa = engageFcfa) => ({
  prevuFcfa,
  engageFcfa,
  payeFcfa,
});

describe("commissions avec et sans budget", () => {
  it("garde en tête celles qui ont une ligne ou une dépense, sans changer leur ordre", () => {
    const c = (nom: string, lignes: unknown[], annuleFcfa = 0) => ({ nom, lignes, annuleFcfa });
    const [avec, sans] = separerCommissions([
      c("a", []),
      c("b", [{}]),
      c("c", [], 5),
      c("d", []),
    ]);
    expect(avec.map(({ nom }) => nom)).toEqual(["b", "c"]);
    expect(sans.map(({ nom }) => nom)).toEqual(["a", "d"]);
  });
});

describe("exécution et dépassement", () => {
  it("arrondit sans annoncer 100 % trop tôt ni masquer un dépassement", () => {
    expect(tauxExecution(montants(1000, 999))).toBe(99);
    expect(tauxExecution(montants(1000, 1000))).toBe(100);
    expect(tauxExecution(montants(1000, 1001))).toBe(101);
    expect(tauxExecution(montants(0, 0))).toBeNull();
  });

  it("dit le taux d’exécution payé sur prévu, pas engagé sur prévu", () => {
    expect(libelleExecution(montants(1000, 900, 250))).toBe("Taux d’exécution\u00A0: 25\u00A0%");
    expect(largeurBarre(montants(1000, 900, 250))).toBe(25);
  });

  it("mesure le dépassement, y compris sans montant prévu", () => {
    expect(depassementFcfa(montants(100, 80))).toBe(0);
    expect(depassementFcfa(montants(100, 130))).toBe(30);
    expect(depassementFcfa(montants(0, 5))).toBe(5);
    expect(largeurBarre(montants(100, 130))).toBe(100);
    expect(largeurBarre(montants(100, 40))).toBe(40);
    expect(largeurBarre(montants(0, 0))).toBe(0);
    expect(libelleExecution(montants(0, 5))).toBe("Dépenses sans montant prévu");
    expect(libelleExecution(montants(0, 0))).toBe("Aucun montant prévu");
  });
});

describe("approbateurs", () => {
  const compte = (role: string, tresorerie = false, actif = true) => ({
    role,
    tresorerie,
    actif,
  });

  it("accepte deux approbateurs actifs dont un administrateur", () => {
    expect(messageApprobateurs([compte("ADMINISTRATEUR"), compte("MEMBRE", true)])).toBeNull();
  });

  it("signale un approbateur seul, l’absence d’administrateur et les comptes désactivés", () => {
    expect(messageApprobateurs([compte("ADMINISTRATEUR"), compte("MEMBRE")])).toContain(
      "un seul compte",
    );
    expect(messageApprobateurs([compte("MEMBRE", true), compte("MEMBRE", true)])).toContain(
      "aucun administrateur",
    );
    expect(
      messageApprobateurs([compte("ADMINISTRATEUR"), compte("MEMBRE", true, false)]),
    ).not.toBeNull();
    expect(messageApprobateurs([])).toContain("aucun compte actif");
  });
});

describe("import CSV", () => {
  it("trie les erreurs par numéro de ligne", () => {
    const rapport = trierErreursImport({
      "ligne.10": ["b"],
      contenu: ["c"],
      "ligne.2": ["a"],
      _global: ["g"],
    });
    expect(rapport.lignes.map(({ numero }) => numero)).toEqual([2, 10]);
    expect(rapport.generales).toEqual(["c", "g"]);
  });

  it("propose un modèle réduit à l’en-tête, avec BOM : aucune ligne importable", () => {
    const modele = modeleImportCsv();
    expect(modele).toBe("\uFEFFcommission;libellé;montant prévu\r\n");
    expect(lireCsv(modele).map(({ cellules }) => cellules)).toEqual([
      ["commission", "libellé", "montant prévu"],
    ]);
  });

  it("refuse avant l’envoi un fichier trop gros ou d’un autre type", () => {
    expect(refusCsv("budget.csv", TAILLE_MAX_IMPORT)).toBeNull();
    expect(refusCsv("budget.csv", TAILLE_MAX_IMPORT + 1)).toContain("600");
    expect(refusCsv("budget.xlsx", 10)).toContain("CSV");
  });
});
