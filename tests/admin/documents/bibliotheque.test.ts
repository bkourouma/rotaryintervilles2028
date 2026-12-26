import { describe, expect, it } from "vitest";

import {
  aPlat,
  cheminDe,
  contenuDeBranche,
  destinations,
  filAriane,
  lienDeposer,
  lireDestination,
  repartirEspaces,
} from "@/components/admin/documents/bibliotheque/arbre";
import {
  auteursDe,
  espacesProposes,
  filtrerVisibilite,
  filtresConserves,
  lienBibliotheque,
  lireFiltres,
  paginerEnMemoire,
  toutLire,
} from "@/components/admin/documents/bibliotheque/filtres";
import {
  ecrireRecherche,
  lireRecherche,
} from "@/components/admin/documents/bibliotheque/memoire";

const DOSSIERS = [
  { id: "a", nom: "Alpha", parentId: null, documents: 1 },
  { id: "b", nom: "Bêta", parentId: "a", documents: 2 },
  { id: "c", nom: "Gamma", parentId: "b", documents: 4 },
  { id: "d", nom: "Delta", parentId: null, documents: 0 },
];

describe("filtres lus de l’adresse", () => {
  it("garde les valeurs admises et ignore le reste", () => {
    const filtres = lireFiltres({
      espace: "finances",
      type: "pdf",
      auteur: "compte1",
      du: "2027-01-05",
      au: "2027-02-30",
      visibilite: "PUBLIC",
      tri: "TITRE",
      page: "3",
      recherche: "nom",
    });
    expect(filtres).toMatchObject({ espace: "finances", du: "2027-01-05", page: 3 });
    expect(filtres.au).toBeUndefined();
    expect(filtres.visibilite).toBeUndefined();
    expect(filtresConserves(filtres)).toEqual({
      espace: "finances",
      type: "pdf",
      auteur: "compte1",
      du: "2027-01-05",
      tri: "TITRE",
    });
  });

  it("ne porte ni tri par défaut ni page 1", () => {
    expect(filtresConserves(lireFiltres({ espace: "inconnu" }))).toEqual({});
    expect(lienBibliotheque({}, 1)).toBe("/admin/documents");
    expect(lienBibliotheque({ type: "pdf" }, 2)).toBe("/admin/documents?type=pdf&page=2");
  });
});

describe("traitements côté écran", () => {
  it("lit toutes les pages", async () => {
    const lus = await toutLire(async (page) => ({ elements: [page], pages: 3 }));
    expect(lus).toEqual([1, 2, 3]);
    expect(await toutLire(async () => ({ elements: [], pages: 0 }))).toEqual([]);
  });

  it("filtre par visibilité puis pagine, sans dépasser la dernière page", () => {
    const documents = [
      { visibilite: "COMITE" as const },
      { visibilite: "RESTREINT" as const },
      { visibilite: "COMITE" as const },
    ];
    expect(filtrerVisibilite(documents, "COMITE")).toHaveLength(2);
    expect(filtrerVisibilite(documents, undefined)).toHaveLength(3);
    expect(paginerEnMemoire([1, 2, 3], 9, 2)).toEqual({
      elements: [3],
      total: 3,
      page: 2,
      pages: 2,
    });
  });

  it("propose les auteurs et les espaces des documents visibles", () => {
    const zoe = { id: "2", nom: "Zoé Essai" };
    expect(auteursDe([{ auteur: zoe }, { auteur: { id: "1", nom: "Éloïse Essai" } }, { auteur: zoe }]))
      .toEqual([
        { valeur: "1", libelle: "Éloïse Essai" },
        { valeur: "2", libelle: "Zoé Essai" },
      ]);
    expect(
      espacesProposes(
        [{ commission: null, nom: "Espace commun" }],
        [{ espace: { commission: "finances", nom: "Finances" } }],
      ).map((e) => e.valeur),
    ).toEqual(["commun", "finances"]);
  });
});

describe("arbre des dossiers", () => {
  it("met l’arbre à plat et remonte le chemin", () => {
    expect(aPlat(DOSSIERS).map((d) => [d.id, d.niveau])).toEqual([
      ["a", 1],
      ["b", 2],
      ["c", 3],
      ["d", 1],
    ]);
    expect(cheminDe(DOSSIERS, "c").map((d) => d.id)).toEqual(["a", "b", "c"]);
    expect(cheminDe(DOSSIERS, "inconnu")).toEqual([]);
  });

  it("compte ce qui suit un déplacement", () => {
    expect(contenuDeBranche(DOSSIERS, "a")).toEqual({ sousDossiers: 2, documents: 7 });
    expect(contenuDeBranche(DOSSIERS, "d")).toEqual({ sousDossiers: 0, documents: 0 });
  });

  it("construit le fil d’Ariane, dernière miette sans lien", () => {
    const miettes = filAriane({ id: "commun", nom: "Espace commun" }, cheminDe(DOSSIERS, "b"));
    expect(miettes).toEqual([
      { libelle: "Documents", href: "/admin/documents" },
      { libelle: "Espace commun", href: "/admin/documents/espaces/commun" },
      { libelle: "Alpha", href: "/admin/documents/espaces/commun/a" },
      { libelle: "Bêta" },
    ]);
  });

  it("propose les destinations hors de la branche et de l’emplacement actuel", () => {
    const valeurs = destinations(
      [
        { id: "commun", nom: "Espace commun", dossiers: DOSSIERS },
        { id: "finances", nom: "Finances", dossiers: [] },
      ],
      { espace: "commun", dossier: DOSSIERS[1]! },
    ).map((d) => d.valeur);
    expect(valeurs).toEqual(["commun|", "commun|d", "finances|"]);
  });

  it("relit une destination et refuse le reste", () => {
    expect(lireDestination("commun|")).toEqual({ espace: "commun" });
    expect(lireDestination("finances|abc")).toEqual({ espace: "finances", parentId: "abc" });
    for (const faux of ["", "commun", "ailleurs|", "commun|a|b", null]) {
      expect(lireDestination(faux)).toBeNull();
    }
    expect(lienDeposer("commun", "a")).toBe("/admin/documents/deposer?espace=commun&dossier=a");
  });
});

describe("recherche mémorisée", () => {
  it("n’est relue que par le compte qui l’a saisie", () => {
    const cookie = ecrireRecherche("compte-1", "budget");
    expect(lireRecherche(cookie, "compte-1")).toBe("budget");
    expect(lireRecherche(cookie, "compte-2")).toBe("");
    expect(lireRecherche("abîmé", "compte-1")).toBe("");
    expect(lireRecherche(undefined, "compte-1")).toBe("");
  });
});

describe("tuiles de l’accueil", () => {
  it("garde l’espace commun et les espaces qui ont des documents", () => {
    const { enTuiles, sansDocument } = repartirEspaces([
      { commission: null, documents: 0 },
      { commission: "a", documents: 2 },
      { commission: "b", documents: 0 },
    ]);
    expect(enTuiles.map((e) => e.commission)).toEqual([null, "a"]);
    expect(sansDocument.map((e) => e.commission)).toEqual(["b"]);
  });
});
