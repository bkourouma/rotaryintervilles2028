import { describe, expect, it } from "vitest";

import {
  reducteur,
  saisieInitiale,
  validerEtape,
  type Saisie,
} from "@/components/inscription/parcours/etat";
import {
  compterFormules,
  ficheACompleter,
  formulePourTous,
  nomPersonne,
  rangerErreurs,
  rangsEnErreur,
  sortieAvantArrivee,
  telephoneLisible,
} from "@/components/inscription/parcours/presentation";

const modifier = (s: Saisie, cle: string, champs: object) =>
  reducteur(s, { type: "modifierParticipant", cle, champs });

/** Payeur participant (p1), un Rotaractien (p2), une invitée (p3). */
function groupe(): Saisie {
  let s = reducteur(saisieInitiale(), { type: "choisirType", valeur: "GROUPE" });
  s = reducteur(s, { type: "ajouterParticipant" });
  s = modifier(s, "p1", { qualite: "ROTARIEN" });
  s = modifier(s, "p2", { qualite: "ROTARACTIEN" });
  return modifier(s, "p3", { qualite: "INVITE" });
}

describe("textes", () => {
  it("nomme une personne ou son rang", () => {
    const vide = { nom: "", prenoms: " ", email: "", telephone: "" };
    expect(nomPersonne(vide, "Participant 2")).toBe("Participant 2");
    expect(nomPersonne({ ...vide, nom: "Testeur ", prenoms: "Alpha" }, "")).toBe("Alpha Testeur");
  });

  it("montre le téléphone tel qu’il sera enregistré", () => {
    expect(telephoneLisible("0700000000").replaceAll("\u00A0", " ")).toBe("+225 07 00 00 00 00");
    expect(telephoneLisible("00 33 6 00 00 00 00")).toBe("+33600000000");
    expect(telephoneLisible(" 12 ")).toBe("12");
  });

  it("signale une sortie du jeudi prévue avant l’arrivée", () => {
    const p = { ...saisieInitiale().participants[0], sortieAgroforesterie: true };
    expect(sortieAvantArrivee({ ...p, jourArrivee: "SAMEDI" })).toBe(true);
    expect(sortieAvantArrivee({ ...p, jourArrivee: "JEUDI" })).toBe(false);
    expect(sortieAvantArrivee(p)).toBe(false);
  });
});

describe("formules du groupe", () => {
  it("donne une formule à tous, sans donner la formule Rotaractien aux autres", () => {
    const tous = formulePourTous(groupe(), "SIMPLE").reduce(reducteur, groupe());
    expect(compterFormules(tous)).toMatchObject([{ code: "SIMPLE", nombre: 3 }]);
    const rotaract = formulePourTous(tous, "ROTARACT").reduce(reducteur, tous);
    expect(compterFormules(rotaract).map(({ code, nombre }) => [code, nombre])).toEqual([
      ["SIMPLE", 2],
      ["ROTARACT", 1],
    ]);
    expect(formulePourTous(rotaract, "ROTARACT")).toEqual([]);
  });
});

describe("erreurs", () => {
  it("n’en perd aucune : sans champ à l’écran, elle devient générale", () => {
    expect(
      rangerErreurs({
        "payeur.email": ["A"],
        "participants.1.club": ["B"],
        participants: ["C"],
        "participants.1": ["D"],
        "participants.1.inconnu": ["E"],
        _global: ["F"],
      }),
    ).toEqual({
      "payeur.email": ["A"],
      "participants.1.club": ["B"],
      _global: ["C", "D", "E", "F"],
    });
  });

  it("déplie la première fiche à compléter", () => {
    // À l’étape 2, le payeur participant n’a pas de fiche.
    expect(ficheACompleter(groupe(), 2)).toBe("p2");
    expect(ficheACompleter(groupe(), 3)).toBe("p1");
    expect(ficheACompleter(modifier(groupe(), "p1", { formule: "SIMPLE" }), 3)).toBe("p2");
    const individuel = reducteur(groupe(), { type: "choisirType", valeur: "INDIVIDUELLE" });
    expect(ficheACompleter(individuel, 3)).toBeNull();
  });

  it("laisse les tailles de t-shirt hors des fiches de séjour", () => {
    const sejour = { jourArrivee: "JEUDI", modeTransport: "AUTRE", hebergement: "NON_DECIDE" };
    let s = groupe();
    for (const cle of ["p1", "p2", "p3"]) s = modifier(s, cle, sejour);
    expect(Object.keys(validerEtape(s, 4))).toHaveLength(3);
    expect(rangsEnErreur(validerEtape(s, 4)).size).toBe(0);
    expect(ficheACompleter(s, 4)).toBeNull();
  });
});
