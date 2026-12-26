// Rendu de chaque écran sans navigateur : structure et textes, pas la mise en page.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { memoriserCreation, memoriserDossier } from "@/components/inscription/commun/memoire";
import type { ModePaiement } from "@/components/inscription/paiement/mode";
import {
  reducteur,
  saisieInitiale,
  sauvegarderParcours,
  type Action,
  type Etape,
  type Saisie,
} from "@/components/inscription/parcours/etat";
import { Parcours } from "@/components/inscription/parcours/Parcours";
import { ParcoursActif } from "@/components/inscription/parcours/ParcoursActif";
import type { StatutDossier } from "@/server/validation/constantes";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/server/actions/inscription", () => ({ creerDossier: vi.fn() }));
vi.mock("@/server/actions/paiement", () => ({
  demarrerPaiement: vi.fn(),
  declarerPaiement: vi.fn(),
}));

function navigateur() {
  const donnees = new Map<string, string>();
  vi.stubGlobal("window", { history: { state: null } });
  vi.stubGlobal("sessionStorage", {
    getItem: (c: string) => donnees.get(c) ?? null,
    setItem: (c: string, v: string) => void donnees.set(c, v),
    removeItem: (c: string) => void donnees.delete(c),
  });
}

const identite = {
  nom: "Testeur",
  prenoms: "Alpha",
  email: "alpha@example.test",
  telephone: "07 00 00 00 00",
};
const reste = {
  qualite: "ROTARIEN",
  club: "Club Exemple",
  formule: "PACK_GALA",
  tailleTshirt: "M",
  jourArrivee: "JEUDI",
  modeTransport: "AUTRE",
  hebergement: "NON_DECIDE",
} as const;

function saisie(type: "INDIVIDUELLE" | "GROUPE"): Saisie {
  const actions: Action[] = [
    { type: "choisirType", valeur: "INDIVIDUELLE" },
    { type: "modifierParticipant", cle: "p1", champs: { ...identite, ...reste } },
    { type: "choisirType", valeur: type },
  ];
  if (type === "GROUPE") {
    actions.push({
      type: "modifierParticipant",
      cle: "p2",
      champs: { ...identite, ...reste, nom: "Exemple", qualite: "ROTARACTIEN" },
    });
  }
  return actions.reduce(reducteur, saisieInitiale());
}

const rendre = (mode: ModePaiement = "en-ligne") =>
  renderToStaticMarkup(createElement(ParcoursActif, { mode }));
const compter = (html: string, motif: RegExp) => html.match(motif)?.length ?? 0;

afterEach(() => vi.unstubAllGlobals());

describe("écrans du parcours", () => {
  it("rend l’attente côté serveur, avec un seul h1", () => {
    const html = renderToStaticMarkup(createElement(Parcours, { mode: "en-ligne" }));
    expect(compter(html, /<h1/g)).toBe(1);
    expect(html).not.toContain("<form");
  });

  it.each(
    (["INDIVIDUELLE", "GROUPE"] as const).flatMap((type) =>
      ([1, 2, 3, 4, 5] as Etape[]).map((etape) => [type, etape] as const),
    ),
  )("%s, étape %i : un seul h1, des identifiants uniques", (type, etape) => {
    navigateur();
    sauvegarderParcours(saisie(type), etape);
    const html = rendre();
    expect(compter(html, /<h1/g)).toBe(1);
    expect(html).toContain(`Étape ${etape} sur 6`);
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const [, vises] of html.matchAll(/ aria-(?:describedby|labelledby)="([^"]+)"/g)) {
      for (const vise of vises.split(" ")) expect(ids).toContain(vise);
    }
  });

  it("propose une case d’accord par personne, non cochée, à l’étape des coordonnées", () => {
    navigateur();
    sauvegarderParcours(saisie("INDIVIDUELLE"), 2);
    const seul = rendre();
    const cases = (html: string) => [...html.matchAll(/<input[^>]*name="[^"]*accordInformation"[^>]*>/g)];
    expect(cases(seul)).toHaveLength(1);
    expect(cases(seul)[0][0]).toContain('type="checkbox"');
    expect(cases(seul)[0][0]).not.toMatch(/checked|required/);
    expect(seul).toContain("J’accepte de recevoir les actualités");
    expect(seul).toContain("Désabonnement possible à tout moment.");

    // En groupe, le payeur participant n’a qu’une case ; la fiche ouverte en a une autre.
    sauvegarderParcours(saisie("GROUPE"), 2);
    const groupe = rendre();
    expect(cases(groupe).map(([c]) => c).filter((c) => c.includes("payeur."))).toHaveLength(1);
    expect(groupe).not.toContain('name="participants.0.accordInformation"');
  });

  it("reprend l’accord au récapitulatif", () => {
    navigateur();
    sauvegarderParcours(saisie("INDIVIDUELLE"), 5);
    expect(rendre()).toContain("Actualités par e-mail ou WhatsApp\u00A0: non");
    sauvegarderParcours(
      reducteur(saisie("INDIVIDUELLE"), {
        type: "modifierParticipant",
        cle: "p1",
        champs: { accordInformation: true },
      }),
      5,
    );
    expect(rendre()).toContain("Actualités par e-mail ou WhatsApp\u00A0: oui");
  });

  it("ne montre la formule Rotaractien qu’aux Rotaractiens", () => {
    navigateur();
    sauvegarderParcours(saisie("INDIVIDUELLE"), 3);
    expect(rendre()).not.toContain('value="ROTARACT"');
    const rotaractien = reducteur(saisie("INDIVIDUELLE"), {
      type: "modifierParticipant",
      cle: "p1",
      champs: { qualite: "ROTARACTIEN" },
    });
    sauvegarderParcours(rotaractien, 3);
    expect(rendre()).toContain('value="ROTARACT"');
  });

  const cree = {
    genre: "dossier",
    reference: "REF-EXEMPLE",
    email: identite.email,
    montantFcfa: 70_000,
    statut: "EN_ATTENTE_PAIEMENT",
  } as const;

  it("ouvre un formulaire vierge après la simple consultation d’un dossier", () => {
    navigateur();
    memoriserDossier(cree);
    const html = rendre();
    expect(html).toContain("Étape 1 sur 6");
    expect(html).not.toContain(cree.reference);
  });

  it("n’annonce à l’étape 6 que ce qui est possible", () => {
    navigateur();
    memoriserCreation(cree);
    expect(rendre("en-ligne")).toContain("Il reste à payer");
    const declare = rendre("declare");
    expect(declare).not.toContain("Il reste à payer");
    expect(declare).toContain("Vous n’avez rien à régler pour l’instant.");
  });

  it.each([
    ["EN_ATTENTE_PAIEMENT", "Continuer vers le paiement"],
    ["PAIEMENT_A_VERIFIER", "Paiement à vérifier"],
    ["PAYE", "Inscription payée"],
  ] satisfies [StatutDossier, string][])("retrouve un dossier %s", (statut, texte) => {
    navigateur();
    memoriserCreation({ ...cree, statut });
    const html = rendre();
    expect(html).toContain(texte);
    expect(html).toContain("REF-EXEMPLE");
    expect(html).toContain("Faire une autre inscription");
    expect(html).not.toContain("<form");
    expect(compter(html, /<h1/g)).toBe(1);
  });
});
