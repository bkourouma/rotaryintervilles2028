import { describe, expect, it } from "vitest";

import {
  champAffiche,
  CLE_PARCOURS,
  effacerParcours,
  erreursAffichees,
  etapeAccessible,
  etapeDeCle,
  formulesProposees,
  participantsInscrits,
  peutRetirer,
  premiereEtapeEnErreur,
  reducteur,
  restaurerParcours,
  saisieInitiale,
  sauvegarderParcours,
  serialiser,
  totalAffiche,
  validerEtape,
  versEntree,
  type Action,
  type Saisie,
  type Stockage,
} from "@/components/inscription/parcours/etat";
import { formules } from "@/content/formules";
import { dossierSchema } from "@/server/validation/inscription";

const agir = (saisie: Saisie, ...actions: Action[]) => actions.reduce(reducteur, saisie);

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
  modeTransport: "CAR_DE_CLUB",
  hebergement: "NON_DECIDE",
} as const;

const modifier = (saisie: Saisie, i: number, champs: object): Saisie =>
  agir(saisie, { type: "modifierParticipant", cle: saisie.participants[i].cle, champs });

function seul(): Saisie {
  const s = agir(saisieInitiale(), { type: "choisirType", valeur: "INDIVIDUELLE" });
  return { ...modifier(s, 0, { ...identite, ...reste }), consentement: true };
}

function groupeDeTrois(): Saisie {
  let s = agir(saisieInitiale(), { type: "choisirType", valeur: "GROUPE" });
  for (const champ of ["nom", "prenoms", "email", "telephone"] as const) {
    s = agir(s, { type: "modifierPayeur", champ, valeur: identite[champ] });
  }
  s = agir(s, { type: "ajouterParticipant" });
  s = modifier(s, 0, reste);
  s = modifier(s, 1, { ...identite, ...reste, nom: "Exemple", formule: "SIMPLE" });
  s = modifier(s, 2, {
    ...identite,
    ...reste,
    nom: "Fictif",
    qualite: "ROTARACTIEN",
    formule: "ROTARACT",
  });
  return { ...s, consentement: true };
}

function memoire(): Stockage & { donnees: Map<string, string> } {
  const donnees = new Map<string, string>();
  return {
    donnees,
    getItem: (c) => donnees.get(c) ?? null,
    setItem: (c, v) => void donnees.set(c, v),
    removeItem: (c) => void donnees.delete(c),
  };
}

describe("étapes et validation", () => {
  it("part sans choix imposé", () => {
    const s = saisieInitiale();
    expect(s.type).toBe("");
    expect(s.participants[0]).toMatchObject({
      formule: "",
      tailleTshirt: "",
      jourArrivee: "",
      modeTransport: "",
      hebergement: "",
      besoinNavette: false,
    });
    expect(Object.keys(validerEtape(s, 1))).toEqual(["type"]);
    expect(etapeAccessible(s)).toBe(1);
  });

  it("borne l'étape accessible", () => {
    const s = seul();
    expect(etapeAccessible(s)).toBe(5);
    expect(etapeAccessible(modifier(s, 0, { nom: "" }))).toBe(2);
    expect(etapeAccessible(modifier(s, 0, { formule: "" }))).toBe(3);
    expect(etapeAccessible(modifier(s, 0, { tailleTshirt: "" }))).toBe(4);
  });

  it("montre les erreurs d'identité une seule fois, sur le champ affiché", () => {
    expect(Object.keys(validerEtape(modifier(seul(), 0, { nom: "" }), 2))).toEqual([
      "participants.0.nom",
    ]);
    const g = agir(groupeDeTrois(), { type: "modifierPayeur", champ: "email", valeur: "x" });
    expect(Object.keys(validerEtape(g, 2))).toEqual(["payeur.email"]);
  });

  it("exige le consentement à l'étape 5", () => {
    const s = agir(seul(), { type: "definirConsentement", valeur: false });
    expect(Object.keys(validerEtape(s, 5))).toEqual(["consentement"]);
    expect(validerEtape(seul(), 5)).toEqual({});
  });
});

describe("groupe", () => {
  it("garde la saisie quand le type change", () => {
    const g = agir(seul(), { type: "choisirType", valeur: "GROUPE" });
    expect(g.payeur).toEqual({ ...identite, accordInformation: false });
    expect(g.participants).toHaveLength(2);
    expect(participantsInscrits(g)[0]).toMatchObject({ ...identite, formule: "PACK_GALA" });
    expect(g.participants[1].club).toBe("Club Exemple");
    const retour = agir(g, { type: "choisirType", valeur: "INDIVIDUELLE" });
    expect(versEntree(retour)).toEqual(versEntree(seul()));
    const trois = agir(groupeDeTrois(), { type: "choisirType", valeur: "INDIVIDUELLE" });
    expect(versEntree(trois).participants).toHaveLength(1);
    expect(agir(trois, { type: "choisirType", valeur: "GROUPE" }).participants).toHaveLength(3);
  });

  it("borne l'ajout à 50 et le retrait à 2", () => {
    let s = agir(saisieInitiale(), { type: "choisirType", valeur: "GROUPE" });
    expect(peutRetirer(s, s.participants[1].cle)).toBe(false);
    for (let i = 0; i < 60; i++) s = agir(s, { type: "ajouterParticipant" });
    expect(s.participants).toHaveLength(50);
    expect(new Set(s.participants.map((p) => p.cle)).size).toBe(50);
    for (const p of s.participants.slice(1)) {
      s = agir(s, { type: "retirerParticipant", cle: p.cle });
    }
    expect(s.participants).toHaveLength(2);
  });

  it("ne retire pas le payeur participant et ignore son identité locale", () => {
    const g = groupeDeTrois();
    expect(peutRetirer(g, g.participants[0].cle)).toBe(false);
    expect(modifier(g, 0, { nom: "Autre" }).participants[0].nom).toBe("");
  });

  it("préserve la personne saisie quand le payeur revient dans le groupe", () => {
    let s = agir(groupeDeTrois(), { type: "definirPayeurParticipe", valeur: false });
    s = modifier(s, 0, { nom: "Invente" });
    expect(versEntree(s).participants[0].nom).toBe("Invente");
    s = agir(s, { type: "definirPayeurParticipe", valeur: true });
    expect(s.participants).toHaveLength(4);
    expect(versEntree(s).participants.map((p) => p.nom).slice(0, 2)).toEqual([
      "Testeur",
      "Invente",
    ]);
  });

  it("applique le séjour à tous, sans taille ni restrictions", () => {
    let s = modifier(groupeDeTrois(), 0, {
      jourArrivee: "SAMEDI",
      besoinNavette: true,
      tailleTshirt: "XL",
      restrictionsAlimentaires: "Sans sel",
    });
    s = agir(s, { type: "appliquerSejour", cle: s.participants[0].cle });
    expect(s.participants[2]).toMatchObject({
      jourArrivee: "SAMEDI",
      besoinNavette: true,
      tailleTshirt: "M",
      restrictionsAlimentaires: "",
    });
  });
});

describe("Rotaractien", () => {
  it("ne propose la formule qu'aux Rotaractiens", () => {
    expect(formulesProposees("ROTARACTIEN")).toContain("ROTARACT");
    expect(formulesProposees("CONJOINT")).not.toContain("ROTARACT");
    expect(formulesProposees("")).not.toContain("ROTARACT");
  });

  it("efface la formule quand la qualité change", () => {
    const g = groupeDeTrois();
    expect(modifier(g, 2, { qualite: "INVITE" }).participants[2].formule).toBe("");
    expect(modifier(g, 1, { qualite: "INVITE" }).participants[1].formule).toBe("SIMPLE");
    expect(modifier(g, 1, { formule: "ROTARACT" }).participants[1].formule).toBe("");
  });
});

describe("erreurs du serveur", () => {
  it("les place sur l'étape et le champ", () => {
    expect(champAffiche(seul(), "payeur.email")).toBe("participants.0.email");
    expect(champAffiche(groupeDeTrois(), "participants.0.telephone")).toBe("payeur.telephone");
    expect(champAffiche(groupeDeTrois(), "participants.1.nom")).toBe("participants.1.nom");
    expect(etapeDeCle("participants.0.email")).toBe(2);
    expect(etapeDeCle("payeur.telephone")).toBe(2);
    expect(etapeDeCle("participants.0.formule")).toBe(3);
    expect(etapeDeCle("participants.0.hebergement")).toBe(4);
    expect(etapeDeCle("_global")).toBe(5);
    const e = erreursAffichees(seul(), {
      "payeur.nom": ["A"],
      "participants.0.nom": ["A"],
    });
    expect(e).toEqual({ "participants.0.nom": ["A"] });
    expect(premiereEtapeEnErreur(e)).toBe(2);
    expect(premiereEtapeEnErreur({})).toBeNull();
  });
});

describe("envoi et total", () => {
  it.each([
    ["seul", seul()],
    ["groupe de 3", groupeDeTrois()],
  ])("est accepté par le schéma du serveur (%s)", (_, saisie) => {
    const entree = versEntree(saisie);
    expect(dossierSchema.safeParse(entree).success).toBe(true);
    expect(JSON.stringify(entree)).not.toMatch(/montant|tarif|total|"cle"|consentement/);
  });

  it("compte 0 sans formule", () => {
    const tarif = (code: string) => formules.find((f) => f.code === code)!.tarifFcfa;
    expect(totalAffiche(saisieInitiale())).toBe(0);
    expect(totalAffiche(groupeDeTrois())).toBe(
      tarif("PACK_GALA") + tarif("SIMPLE") + tarif("ROTARACT"),
    );
    expect(totalAffiche(modifier(groupeDeTrois(), 1, { formule: "" }))).toBe(
      tarif("PACK_GALA") + tarif("ROTARACT"),
    );
  });
});

describe("mémoire de session", () => {
  it("restaure la saisie et borne l'étape, puis efface", () => {
    const stockage = memoire();
    sauvegarderParcours(groupeDeTrois(), 4, stockage);
    expect(restaurerParcours(stockage)).toEqual({ saisie: groupeDeTrois(), etape: 4 });
    sauvegarderParcours(modifier(seul(), 0, { formule: "" }), 5, stockage);
    expect(restaurerParcours(stockage)?.etape).toBe(3);
    effacerParcours(stockage);
    expect(restaurerParcours(stockage)).toBeNull();
  });

  it("ignore un contenu corrompu ou d'une autre forme", () => {
    const bon = JSON.parse(serialiser(seul(), 2));
    const essais = [
      "{",
      "null",
      "[]",
      JSON.stringify({ ...bon, version: 0 }),
      JSON.stringify({ ...bon, etape: "2" }),
      JSON.stringify({ ...bon, saisie: { ...bon.saisie, participants: [] } }),
      JSON.stringify({ ...bon, saisie: { ...bon.saisie, payeur: null } }),
      JSON.stringify({
        ...bon,
        saisie: {
          ...bon.saisie,
          participants: [{ ...bon.saisie.participants[0], qualite: "AUTRE" }],
        },
      }),
    ];
    const stockage = memoire();
    for (const essai of essais) {
      stockage.donnees.set(CLE_PARCOURS, essai);
      expect(restaurerParcours(stockage)).toBeNull();
    }
  });

  it("ne lève pas si le stockage est indisponible", () => {
    const refuse = () => {
      throw new Error("refusé");
    };
    const casse: Stockage = { getItem: refuse, setItem: refuse, removeItem: refuse };
    for (const stockage of [casse, null]) {
      expect(() => sauvegarderParcours(seul(), 2, stockage)).not.toThrow();
      expect(restaurerParcours(stockage)).toBeNull();
      expect(() => effacerParcours(stockage)).not.toThrow();
    }
    expect(restaurerParcours()).toBeNull();
  });
});

describe("accord aux messages d’information", () => {
  const cocher = (s: Saisie, i: number, valeur = true) =>
    modifier(s, i, { accordInformation: valeur });
  const accords = (s: Saisie) => {
    const entree = versEntree(s);
    return [entree.payeur, ...entree.participants].map((p) => p.accordInformation);
  };

  it("n’est coché pour personne par défaut", () => {
    expect(accords(seul())).toEqual([false, false]);
    expect(accords(groupeDeTrois())).toEqual([false, false, false, false]);
  });

  it("part à l’identique dans le payeur et le participant quand c’est la même personne", () => {
    expect(accords(cocher(seul(), 0))).toEqual([true, true]);
    const g = agir(groupeDeTrois(), { type: "definirAccordPayeur", valeur: true });
    expect(accords(g)).toEqual([true, true, false, false]);
    // La case du participant qui paie n’existe pas : sa valeur locale est ignorée.
    expect(accords(cocher(groupeDeTrois(), 0))).toEqual([false, false, false, false]);
    expect(accords(cocher(g, 2))).toEqual([true, true, false, true]);
    expect(dossierSchema.parse(versEntree(cocher(g, 2))).participants[2].accordInformation).toBe(
      true,
    );
  });

  it("suit un changement d’avis après retour en arrière", () => {
    let s = agir(cocher(seul(), 0), { type: "choisirType", valeur: "GROUPE" });
    expect(accords(s)).toEqual([true, true, false]);
    s = agir(s, { type: "definirAccordPayeur", valeur: false });
    s = agir(s, { type: "choisirType", valeur: "INDIVIDUELLE" });
    expect(accords(s)).toEqual([false, false]);
    s = agir(cocher(s, 0), { type: "choisirType", valeur: "GROUPE" });
    expect(accords(s)).toEqual([true, true, false]);
  });

  it("ne passe jamais à une autre personne", () => {
    // Coché avant toute saisie : il reste celui du payeur, pas d’un autre participant.
    let s = agir(saisieInitiale(), { type: "choisirType", valeur: "INDIVIDUELLE" });
    s = agir(cocher(s, 0), { type: "choisirType", valeur: "GROUPE" });
    s = agir(s, { type: "definirPayeurParticipe", valeur: false });
    expect(accords(s)).toEqual([true, false, false]);
  });

  it("est conservé par le brouillon, et vaut « non » s’il manque ou après effacement", () => {
    const stockage = memoire();
    const g = cocher(agir(groupeDeTrois(), { type: "definirAccordPayeur", valeur: true }), 1);
    sauvegarderParcours(g, 2, stockage);
    expect(accords(restaurerParcours(stockage)!.saisie)).toEqual([true, true, true, false]);
    const ancien = JSON.parse(serialiser(g, 2));
    delete ancien.saisie.payeur.accordInformation;
    ancien.saisie.participants[1].accordInformation = "oui";
    stockage.donnees.set(CLE_PARCOURS, JSON.stringify(ancien));
    expect(accords(restaurerParcours(stockage)!.saisie)).toEqual([false, false, false, false]);
    expect(accords(agir(g, { type: "reinitialiser" }))).toEqual([false, false]);
  });
});
