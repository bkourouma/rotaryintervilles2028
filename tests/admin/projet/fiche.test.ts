import { describe, expect, it } from "vitest";

import { commissionsCreables } from "@/components/admin/projet/fiche/acces";
import { phraseHistorique } from "@/components/admin/projet/fiche/phrases";
import {
  comptesProposes,
  decouperEtiquettes,
  erreursDuChamp,
  erreursGenerales,
  jalonsProposes,
  lireSaisieActivite,
  nouvelOrdre,
} from "@/components/admin/projet/fiche/saisie";
import { espacer } from "@/components/ui/Texte.typo";
import type { Profil } from "@/server/projet/droits";

const phrase = (champ: string, avant: string | null, apres: string | null) =>
  phraseHistorique({ auteur: { nom: "Compte A" }, champ, libelle: champ, avant, apres }).replace(
    /\u00A0/g,
    " ",
  );

describe("historique en phrases", () => {
  it("dit les dates et les valeurs", () => {
    expect(phrase("echeance", "1er mars 2027", "5 mars 2027")).toBe(
      "Compte A a changé l’échéance du 1er mars 2027 au 5 mars 2027.",
    );
    expect(phrase("echeance", null, "5 mars 2027")).toBe(
      "Compte A a fixé l’échéance au 5 mars 2027.",
    );
    expect(phrase("dateDebut", "5 mars 2027", null)).toBe(
      "Compte A a retiré la date de début du 5 mars 2027.",
    );
    expect(phrase("statut", "À faire", "En cours")).toBe(
      "Compte A a changé le statut de « À faire » à « En cours ».",
    );
    expect(phrase("jalon", null, "Étape fictive")).toBe(
      "Compte A a choisi « Étape fictive » pour le jalon.",
    );
    expect(phrase("avancement", "10 %", "40 %")).toBe(
      "Compte A a changé l’avancement de 10 % à 40 %.",
    );
    expect(phrase("creation", null, "Titre")).toBe("Compte A a créé l’activité.");
  });

  it("dit qui entre et qui sort", () => {
    expect(phrase("participants", "Compte B, Compte C", "Compte C, Compte D")).toBe(
      "Compte A a ajouté Compte D et retiré Compte B aux participants.",
    );
    expect(phrase("participants", "Compte B", null)).toBe(
      "Compte A a retiré Compte B des participants.",
    );
    expect(phrase("responsable", "Compte B", "Compte C")).toBe(
      "Compte A a confié l’activité à Compte C à la place de Compte B.",
    );
  });

  it("distingue les gestes sur les sous-tâches", () => {
    expect(phrase("sousTaches", null, "Réserver")).toContain("a ajouté la sous-tâche « Réserver »");
    expect(phrase("sousTaches", "Réserver", null)).toContain("a supprimé la sous-tâche");
    expect(phrase("sousTaches", "À faire : Réserver", "Faite : Réserver")).toContain("a coché");
    expect(phrase("sousTaches", "Faite : Réserver", "À faire : Réserver")).toContain("a décoché");
    expect(phrase("sousTaches", "Un ; Deux", "Deux ; Un")).toBe(
      "Compte A a changé l’ordre des sous-tâches.",
    );
    expect(phrase("sousTaches", "Salle", "Grande salle")).toContain(
      "a renommé la sous-tâche « Salle » en « Grande salle »",
    );
  });

  it("dit les pièces jointes et le blocage", () => {
    expect(phrase("piecesJointes", null, "plan.pdf")).toContain("a ajouté la pièce jointe");
    expect(phrase("piecesJointes", "plan.pdf", null)).toContain("a retiré la pièce jointe");
    expect(phrase("motifBlocage", null, "Devis attendu")).toContain("« Devis attendu »");
    expect(phrase("description", "a", "b")).toBe("Compte A a modifié la description.");
  });
});

describe("saisie du formulaire", () => {
  it("convertit le FormData sans effacer un champ absent", () => {
    const formulaire = new FormData();
    formulaire.set("titre", "Préparer la salle");
    formulaire.set("echeance", "");
    formulaire.set("etiquettes", " a, b ,, ");
    formulaire.append("participantIds", "1");
    formulaire.append("participantIds", "2");
    const lu = lireSaisieActivite(formulaire);
    expect(lu.participantIds).toEqual(["1", "2"]);
    expect(lu.etiquettes).toEqual(["a", "b"]);
    expect(lu.echeance).toBe("");
    expect(lu.jalonId).toBeUndefined();
    expect(decouperEtiquettes("")).toEqual([]);
  });

  it("range les erreurs au champ, le reste au bandeau", () => {
    const erreurs = { "etiquettes.1": ["Trop long."], commission: ["Choisissez."], _global: ["Non."] };
    expect(erreursDuChamp(erreurs, "etiquettes")).toEqual(["Trop long."]);
    expect(erreursDuChamp(erreurs, "titre")).toEqual([]);
    expect(erreursGenerales(erreurs)).toEqual(["Choisissez.", "Non."]);
  });

  it("ne retire personne à son insu, et nomme les écartés d’un déplacement", () => {
    const affectables = [{ id: "1", nom: "Compte B" }];
    const affectes = [
      { id: "2", nom: "Compte C" },
      { id: "2", nom: "Compte C" },
    ];
    expect(comptesProposes(affectables, affectes, true).comptes).toEqual([
      { id: "1", nom: "Compte B" },
      { id: "2", nom: "Compte C (n’est plus membre)" },
    ]);
    expect(comptesProposes(affectables, affectes, false)).toEqual({
      comptes: affectables,
      ecartes: ["Compte C"],
    });
  });

  it("propose les jalons transversaux ou de la commission", () => {
    const jalon = (id: string, commission: string | null, statut = "A_VENIR") => ({
      id,
      titre: id,
      commission,
      statut,
      libelleEcheance: "",
    });
    const jalons = [
      jalon("t", null),
      jalon("f", "finances"),
      jalon("x", "transport"),
      jalon("a", null, "ANNULE"),
    ];
    expect(jalonsProposes(jalons, "finances").map((j) => j.valeur)).toEqual(["t", "f"]);
    expect(jalonsProposes(jalons, "finances", "a").map((j) => j.valeur)).toEqual(["t", "f", "a"]);
  });

  it("échange deux sous-tâches voisines", () => {
    expect(nouvelOrdre(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"]);
    expect(nouvelOrdre(["a", "b", "c"], 1, 1)).toEqual(["a", "c", "b"]);
    expect(nouvelOrdre(["a", "b"], 0, -1)).toEqual(["a", "b"]);
  });
});

describe("droit de créer", () => {
  const profil = (surcharge: Partial<Profil>): Profil => ({
    id: "1",
    nom: "Compte A",
    role: "MEMBRE" as Profil["role"],
    actif: true,
    tresorerie: false,
    appartenances: [],
    ...surcharge,
  });

  it("réserve la création à l’administrateur et aux responsables de commission", () => {
    expect(commissionsCreables(null)).toEqual([]);
    expect(commissionsCreables(profil({ role: "ADMINISTRATEUR" }))).toHaveLength(13);
    expect(
      commissionsCreables(
        profil({
          appartenances: [
            { commission: "finances", role: "RESPONSABLE" },
            { commission: "transport", role: "MEMBRE" },
          ],
        }),
      ),
    ).toEqual(["finances"]);
  });
});

describe("guillemets de l’historique", () => {
  it("sont insécables une fois affichés, sans espace doublée", () => {
    const lu = espacer(
      phraseHistorique({
        auteur: { nom: "Compte A" },
        champ: "statut",
        libelle: "Statut",
        avant: "À faire",
        apres: "En cours",
      }),
    );
    expect(lu).toContain("«\u00A0À faire\u00A0» à «\u00A0En cours\u00A0»");
    expect(lu).not.toMatch(/\s{2}/);
  });
});
