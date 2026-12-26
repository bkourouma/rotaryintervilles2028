import { describe, expect, it } from "vitest";

import {
  completerComptes,
  entreeListe,
  erreurAffichee,
  erreurDeListe,
  lignes,
  lireFiltresReunions,
  lireSaisieCompteRendu,
  remettreRangs,
  texteDestinataires,
  valeursAffichees,
  lignesVides,
  type ValeursCompteRendu,
} from "@/components/admin/projet/reunions/saisies";
import { creationCompteRenduSchema } from "@/server/projet/validation/reunions";

type Ligne = [id: string, libelle: string, commission?: string, resp?: string, echeance?: string];

function formulaire(actions: Ligne[], retirer: string[] = []): FormData {
  const f = new FormData();
  f.set("titre", "Point d’essai");
  f.set("date", "2027-03-01");
  f.set("invites", " Invité Fictif \r\n\r\nSecond Essai");
  f.set("decisions", "Décision A\n\n  Décision B ");
  for (const [id, libelle, commission = "", resp = "", echeance = ""] of actions) {
    f.append("actionId", id);
    f.append("actionLibelle", libelle);
    f.append("actionCommission", commission);
    f.append("actionResponsable", resp);
    f.append("actionEcheance", echeance);
  }
  retirer.forEach((id) => f.append("actionRetirer", id));
  return f;
}

describe("saisie d’un compte rendu", () => {
  it("découpe « une par ligne » en ignorant les vides", () => {
    expect(lignes(" a \r\n\n b")).toEqual(["a", "b"]);
  });

  it("garde les id, ignore les lignes vides et les actions retirées", () => {
    const { entree, rangs } = lireSaisieCompteRendu(
      formulaire(
        [
          ["a1", "Garder"],
          ["a2", "Retirer"],
          ["", ""],
          ["", "Nouvelle"],
          ["", "", "", "c1"],
        ],
        ["a2"],
      ),
    );
    expect(entree.actions.map((a) => ("id" in a ? a.id : a.libelle))).toEqual([
      "a1",
      "Nouvelle",
      "",
    ]);
    expect(rangs).toEqual([0, 3, 4]);
    expect(entree.invites).toEqual(["Invité Fictif", "Second Essai"]);
    expect(entree.decisions).toEqual(["Décision A", "Décision B"]);
    expect(entree.presentIds).toEqual([]);
  });

  it("produit une entrée que le moteur accepte, champs facultatifs vides compris", () => {
    const f = formulaire([
      ["", "Réserver la salle"],
      ["", ""],
    ]);
    f.set("commission", "");
    f.set("lieu", "");
    f.set("lienVisio", "");
    f.set("ordreDuJour", "");
    const lu = creationCompteRenduSchema.safeParse(lireSaisieCompteRendu(f).entree);
    expect(lu.success).toBe(true);
  });

  it("envoie une action existante vidée, pour que le moteur la refuse", () => {
    expect(lireSaisieCompteRendu(formulaire([["a1", ""]])).entree.actions).toHaveLength(1);
  });

  it("replace les erreurs sur les lignes du formulaire", () => {
    expect(remettreRangs({ "actions.1.responsableId": ["x"], titre: ["y"] }, [0, 3])).toEqual({
      "actions.3.responsableId": ["x"],
      titre: ["y"],
    });
    expect(erreurAffichee("actions.3.responsableId")).toBe(true);
    expect(erreurAffichee("actions")).toBe(false);
    expect(erreurAffichee("_global")).toBe(false);
    expect(erreurDeListe({ "decisions.1": ["Trop long."] }, "decisions", "Décision")).toBe(
      "Décision n° 2 : Trop long.",
    );
  });

  it("rend les saisies refusées, avec les actions converties toujours marquées", () => {
    const initial: ValeursCompteRendu = {
      titre: "Ancien",
      date: "2027-01-01",
      commission: "finances",
      lieu: "",
      lienVisio: "",
      ordreDuJour: "",
      presentIds: ["c1"],
      invites: "",
      decisions: "",
      actions: [{ ...lignesVides(1)[0], id: "a1", libelle: "Convertie", convertie: true }],
    };
    expect(valeursAffichees(initial, undefined)).toBe(initial);
    const rendu = valeursAffichees(initial, {
      titre: ["Saisi"],
      presentIds: [],
      actionId: ["a1", ""],
      actionLibelle: ["Changée", "Neuve"],
    });
    expect(rendu.titre).toBe("Saisi");
    expect(rendu.presentIds).toEqual([]);
    expect(rendu.actions.map((a) => [a.libelle, a.convertie])).toEqual([
      ["Changée", true],
      ["Neuve", false],
    ]);
  });
});

describe("affichage des réunions", () => {
  it("n’accepte que des filtres de listes fermées", () => {
    const f = lireFiltresReunions({ filtre: "pleniere", statut: "VALIDE", page: "2" });
    expect(entreeListe(f)).toEqual({ pleniere: true, statut: "VALIDE", page: 2 });
    expect(entreeListe(lireFiltresReunions({ filtre: "finances" }))).toEqual({
      commission: "finances",
      page: 1,
    });
    expect(lireFiltresReunions({ filtre: "xx", statut: "yy" })).toEqual({
      filtre: "",
      statut: "",
      page: 1,
    });
  });

  it("garde parmi les comptes ceux déjà choisis", () => {
    const a = { id: "a", nom: "Compte A" };
    const b = { id: "b", nom: "Compte B" };
    expect(completerComptes([a], [b, null, a])).toEqual([a, b]);
  });

  it("dit qui la publication prévient", () => {
    expect(texteDestinataires("finances")).toContain("membres de la commission");
    expect(texteDestinataires(null)).toContain("Tous les comptes");
  });
});
