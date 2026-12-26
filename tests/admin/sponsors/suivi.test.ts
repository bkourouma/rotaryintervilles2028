// Logique d’affichage du suivi d’une entreprise (données manifestement fictives).
import { describe, expect, it } from "vitest";

import { FAITS_SUIVI } from "@/components/admin/sponsors/suivi/faits";
import {
  CHAMPS_CONTACT,
  joursEntre,
  nomContact,
  optionsResponsable,
  phraseEcheance,
  repereRelance,
  saisie,
  separerRecents,
} from "@/components/admin/sponsors/suivi/logique";

describe("journal des échanges", () => {
  it("garde les plus récents en tête et replie le reste", () => {
    const { recents, anciens } = separerRecents([7, 6, 5, 4, 3, 2, 1]);
    expect(recents).toEqual([7, 6, 5, 4, 3]);
    expect(anciens).toEqual([2, 1]);
    expect(separerRecents([1]).anciens).toEqual([]);
  });

  it("dit l’état de la relance en toutes lettres", () => {
    const echange = { relanceLe: "2027-03-01", relanceFaite: false, relanceDue: false };
    expect(repereRelance({ ...echange, relanceLe: null })).toBeNull();
    expect(repereRelance(echange)?.texte).toBe("Relance prévue le 1er mars 2027");
    expect(repereRelance({ ...echange, relanceDue: true })?.texte).toContain("à faire");
    expect(repereRelance({ ...echange, relanceFaite: true })?.texte).toContain("faite");
  });
});

describe("contreparties", () => {
  it("dit le retard et sa durée", () => {
    expect(joursEntre("2027-02-28", "2027-03-02")).toBe(2);
    expect(phraseEcheance({ echeance: null, enRetard: false }, "2027-03-02")).toBe(
      "Sans échéance.",
    );
    expect(phraseEcheance({ echeance: "2027-03-01", enRetard: true }, "2027-03-02")).toBe(
      "En retard de 1\u00A0jour\u00A0: l’échéance était le 1er mars 2027.",
    );
    expect(phraseEcheance({ echeance: "2027-04-01", enRetard: false }, "2027-03-02")).toBe(
      "Échéance\u00A0: 1er avril 2027.",
    );
  });

  it("garde proposé un responsable qui n’a plus accès", () => {
    const porteurs = [{ id: "a", nom: "Compte A" }];
    expect(optionsResponsable(porteurs, porteurs[0])).toHaveLength(1);
    expect(optionsResponsable(porteurs, { id: "b", nom: "Compte B" })[1]).toEqual({
      valeur: "b",
      libelle: "Compte B (n’a plus accès)",
    });
  });

  it("accorde le nombre ajouté", () => {
    expect(FAITS_SUIVI["contreparties-ajoutees"](2).detail).toContain("contreparties ajoutées");
    expect(FAITS_SUIVI["contreparties-ajoutees"](1).code).toBe(
      "sponsors-suivi.contreparties-ajoutees",
    );
  });
});

describe("formulaires", () => {
  it("lit les champs nommés, vides quand absents", () => {
    const formulaire = new FormData();
    formulaire.set("nom", "Essai");
    formulaire.set("intrus", "x");
    expect(saisie(formulaire, CHAMPS_CONTACT)).toEqual({
      nom: "Essai",
      prenoms: "",
      fonction: "",
      email: "",
      telephone: "",
    });
    expect(nomContact({ prenoms: null, nom: "Essai" })).toBe("Essai");
    expect(nomContact({ prenoms: "Personne", nom: "Fictive" })).toBe("Personne Fictive");
  });
});
