import { describe, expect, it } from "vitest";

import type { DossierMemorise } from "@/components/inscription/commun/memoire";
import { reducteur, saisieInitiale, type Saisie } from "@/components/inscription/parcours/etat";
import {
  avecEntree,
  depart,
  etapeDemandee,
  etapeSuivante,
  lireEntree,
  peutRejoindreRecapitulatif,
} from "@/components/inscription/parcours/navigation";

function seul(champs: object = {}): Saisie {
  const s = reducteur(saisieInitiale(), { type: "choisirType", valeur: "INDIVIDUELLE" });
  return reducteur(s, {
    type: "modifierParticipant",
    cle: "p1",
    champs: {
      nom: "Testeur",
      prenoms: "Alpha",
      email: "alpha@example.test",
      telephone: "07 00 00 00 00",
      qualite: "ROTARACTIEN",
      club: "Club Exemple",
      formule: "ROTARACT",
      tailleTshirt: "M",
      jourArrivee: "JEUDI",
      modeTransport: "AUTRE",
      hebergement: "NON_DECIDE",
      ...champs,
    },
  });
}

const dossier: DossierMemorise = {
  genre: "dossier",
  reference: "REF-EXEMPLE",
  email: "alpha@example.test",
  montantFcfa: 25_000,
  statut: "EN_ATTENTE_PAIEMENT",
};

describe("entrées d’historique", () => {
  it("garde les clés internes du routeur et relit l’entrée", () => {
    const etat = avecEntree({ __NA: true }, null, { etape: 3, rang: 2, depuis: 2 });
    expect(etat).toMatchObject({ __NA: true });
    expect(lireEntree(etat)).toEqual({ etape: 3, rang: 2, depuis: 2 });
    const suivant = avecEntree({ __NA: true }, etat, { etape: 4, rang: 3 });
    expect(lireEntree(suivant)).toEqual({ etape: 4, rang: 3 });
  });

  it("ignore un état absent ou invalide", () => {
    for (const etat of [null, undefined, "x", {}, { parcoursInscription: { etape: 9, rang: 0 } }]) {
      expect(lireEntree(etat)).toBeNull();
    }
    expect(lireEntree({ parcoursInscription: { etape: 2, rang: -1 } })).toBeNull();
  });
});

describe("étape montrée", () => {
  it("borne le retour et l’avance du navigateur", () => {
    expect(etapeDemandee({ etape: 5, rang: 4 }, 2, seul({ formule: "" }))).toBe(3);
    expect(etapeDemandee({ etape: 2, rang: 1 }, 4, seul())).toBe(2);
    expect(etapeDemandee({ etape: 6, rang: 0 }, 1, saisieInitiale())).toBe(1);
    expect(etapeDemandee(null, 2, seul())).toBe(2);
  });

  it("revient au récapitulatif après une correction, si tout reste valable", () => {
    expect(etapeSuivante(seul(), 2, 3)).toBe(3);
    expect(etapeSuivante(seul(), 2, 5)).toBe(5);
    // La qualité change : la formule Rotaractien tombe, il faut repasser par l’étape 3.
    const change = seul({ qualite: "INVITE" });
    expect(change.participants[0].formule).toBe("");
    expect(peutRejoindreRecapitulatif(change, 2, 5)).toBe(false);
    expect(etapeSuivante(change, 2, 5)).toBe(3);
  });
});

describe("premier écran", () => {
  it("part de zéro sans mémoire", () => {
    expect(depart(null, null, null)).toEqual({
      saisie: saisieInitiale(),
      etape: 1,
      dossier: null,
    });
  });

  it("reprend la saisie, à l’étape de l’entrée d’historique si elle existe", () => {
    const parcours = { saisie: seul(), etape: 4 as const };
    expect(depart(parcours, null, null).etape).toBe(4);
    expect(depart(parcours, null, { etape: 2, rang: 1 }).etape).toBe(2);
    expect(depart(parcours, dossier, null)).toMatchObject({ etape: 4, dossier: null });
  });

  it("revient au paiement d’un dossier créé, sauf pour un club", () => {
    expect(depart(null, dossier, null).dossier).toEqual(dossier);
    expect(depart({ saisie: saisieInitiale(), etape: 1 }, dossier, null).dossier).toEqual(dossier);
    expect(depart(null, { ...dossier, genre: "club" }, null).dossier).toBeNull();
  });
});
