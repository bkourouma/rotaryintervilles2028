import { describe, expect, it } from "vitest";

import {
  grouperParPeriode,
  mesCommissions,
  phraseHistorique,
  resumeIndicateurs,
  retardsEtBlocages,
  texteCompteARebours,
} from "@/components/admin/projet/bord/affichage";
import type { TableauDeBord } from "@/server/projet/lectures/tableauDeBord";
import type { ResumeActivite } from "@/server/projet/lectures/vues";

const plat = (texte: string) => texte.replace(/\u00A0/g, " ");
const activite = (id: string, echeance: string | null) => ({ id, echeance }) as ResumeActivite;

describe("tableau de bord", () => {
  it("range les activités par période et omet les périodes vides", () => {
    // 2027-01-06 est un mercredi ; la semaine finit le dimanche 10.
    const groupes = grouperParPeriode(
      [activite("a", "2027-01-05"), activite("b", "2027-01-10"), activite("c", "2027-01-11")],
      "2027-01-06",
    );
    expect(groupes.map((g) => [g.periode, g.activites.map((a) => a.id)])).toEqual([
      ["retard", ["a"]],
      ["semaine", ["b"]],
      ["ensuite", ["c"]],
    ]);
  });

  it("résume les nombres et le compte à rebours", () => {
    expect(resumeIndicateurs({ total: 0, enRetard: 0, bloquees: 0 })).toBe("Aucune activité");
    expect(plat(resumeIndicateurs({ total: 4, enRetard: 2, bloquees: 1 }))).toBe(
      "4 activités, 2 en retard, 1 bloquée",
    );
    expect(plat(resumeIndicateurs({ total: 1, enRetard: 0, bloquees: 0 }))).toBe("1 activité");
    const compte = { mois: "2028-02", libelle: "février 2028", moisRestants: 14 };
    expect(plat(texteCompteARebours(compte))).toBe(
      "Plus que 14 mois avant la rencontre de février 2028.",
    );
    expect(texteCompteARebours({ ...compte, moisRestants: 0 })).toContain("ce mois-ci");
  });

  it("met en tête les commissions dirigées et ne répète pas une activité signalée", () => {
    const poles = [
      { commissions: [{ commission: "finances" }, { commission: "transport" }] },
    ] as TableauDeBord["poles"];
    expect(
      mesCommissions(poles, [
        { commission: "finances", role: "MEMBRE" },
        { commission: "transport", role: "RESPONSABLE" },
      ]).map((c) => c.commission),
    ).toEqual(["transport", "finances"]);
    const retard = activite("a", null);
    expect(retardsEtBlocages([retard], [retard, activite("b", null)]).map((a) => a.id)).toEqual([
      "a",
      "b",
    ]);
  });

  it("écrit l’historique en phrases, sans identifiant ni texte libre", () => {
    const phrase = (champ: string, apres: string | null) =>
      plat(phraseHistorique("Personne Fictive", champ, apres, "Essai"));
    expect(phrase("statut", "EN_COURS")).toBe(
      "Personne Fictive a changé le statut de « Essai » : En cours.",
    );
    expect(phrase("avancement", "40")).toContain(": 40 %");
    expect(phrase("echeance", "2027-03-01")).toContain("1er mars 2027");
    expect(phrase("responsable", "id-secret")).toBe(
      "Personne Fictive a changé le responsable de « Essai ».",
    );
    expect(phrase("motifBlocage", "Texte libre")).not.toContain("Texte libre");
  });
});
