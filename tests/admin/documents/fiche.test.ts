import { existsSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  delaisCorbeille,
  descriptionVisibilite,
  lienCible,
  lireDestination,
  optionsDossiers,
  optionsStatut,
  optionsVisibilite,
  texteCorbeille,
  textePurge,
  traduireDetails,
  valeurDestination,
} from "@/components/admin/documents/fiche/affichage";
import { DocumentsLies } from "@/components/admin/projet/fiche/DocumentsLies";
import { refusFichier } from "@/components/admin/documents/partage/fichiers";
import type { Profil } from "@/server/projet/droits";

const MAX = 25 * 1024 * 1024;

const profil = (role: string, appartenances: unknown[] = []) =>
  ({ id: "c1", nom: "Compte Essai", actif: true, role, appartenances }) as unknown as Profil;

describe("refus d’un fichier : le message dit quoi faire", () => {
  it.each([
    ["note.doc", 10, /PDF ou en format récent/],
    ["tableau.xlsm", 10, /sans macros/],
    ["photo.HEIC", 10, /JPEG/],
    ["gros.pdf", MAX + 1, /Réduisez-le ou découpez-le/],
    ["page.html", 10, /Formats admis/],
  ])("%s", (nom, taille, attendu) => {
    expect(refusFichier(nom, taille, MAX)).toMatch(attendu);
  });

  it("laisse passer un PDF", () => {
    expect(refusFichier("essai.pdf", 10, MAX)).toBeNull();
  });
});

describe("visibilités proposées au dépôt", () => {
  const valeurs = (p: Profil, commission: string | null) =>
    optionsVisibilite(p, commission).map((o) => o.valeur);

  it("un membre n’a que la visibilité par défaut", () => {
    const membre = profil("MEMBRE", [{ commission: "finances", role: "MEMBRE" }]);
    expect(valeurs(membre, "finances")).toEqual(["COMMISSION"]);
    expect(valeurs(membre, null)).toEqual(["COMITE"]);
  });

  it("un responsable choisit dans sa commission", () => {
    const responsable = profil("MEMBRE", [{ commission: "finances", role: "RESPONSABLE" }]);
    expect(valeurs(responsable, "finances")).toEqual(["COMITE", "COMMISSION", "RESTREINT"]);
  });

  it("pas de visibilité « commission » dans l’espace commun", () => {
    expect(valeurs(profil("ADMINISTRATEUR"), null)).toEqual(["COMITE", "RESTREINT"]);
  });

  it("hors commission, rien", () => {
    expect(valeurs(profil("MEMBRE"), "finances")).toEqual([]);
  });

  it("décrit qui voit, sans commission dans l’espace commun", () => {
    expect(descriptionVisibilite("RESTREINT", null)).not.toMatch(/commission/);
  });
});

describe("rangement", () => {
  it("nomme les dossiers par leur chemin, sans boucler", () => {
    expect(
      optionsDossiers([
        { id: "b", nom: "Devis", parentId: "a" },
        { id: "a", nom: "Achats", parentId: null },
        { id: "x", nom: "X", parentId: "x" },
      ]).map((o) => o.libelle),
    ).toEqual(["Achats", "Achats / Devis", "X"]);
  });

  it("code et relit une destination", () => {
    expect(lireDestination(valeurDestination(null))).toEqual({ espace: "commun", dossierId: "" });
    expect(lireDestination(valeurDestination("finances", "d1"))).toEqual({
      espace: "finances",
      dossierId: "d1",
    });
  });

  it("ne propose pas le statut courant", () => {
    expect(optionsStatut(["BROUILLON", "VALIDE"], "VALIDE").map((o) => o.valeur)).toEqual([
      "BROUILLON",
    ]);
  });
});

describe("textes de confirmation", () => {
  it("corbeille : annonce le délai ; purge : irréversible", () => {
    expect(texteCorbeille(30)).toContain("30 jours");
    expect(textePurge("Essai")).toContain("irréversible");
  });
});

describe("journal", () => {
  const noms = {
    comptes: new Map([["c1", "Compte Essai"]]),
    dossiers: new Map([["d1", "Achats"]]),
  };
  const traduire = (details: string) => traduireDetails(details, noms);

  it("remplace les identifiants et les codes", () => {
    const texte = traduire("Tout le comité → Personnes désignées ; ajoutés : c1, zz9");
    expect(texte).toContain("Compte Essai, un compte");
    expect(texte).not.toContain("zz9");
    expect(traduire("COMMISSION → COMITE")).toBe("Membres de la commission → Tout le comité");
    expect(traduire("Espace commun → finances ; dossier d1")).toBe(
      "Espace commun → Finances\u00A0; dossier « Achats »",
    );
    expect(traduire("Lien ajouté : dépense cm123")).toBe("Lien ajouté\u00A0: dépense");
  });

  it("sans détail, rien", () => {
    expect(traduireDetails(null, noms)).toBeNull();
  });
});

describe("délais de la corbeille", () => {
  const supprime = {
    supprimeLe: new Date("2027-01-01T10:00:00Z"),
    restaurableJusquau: "2027-01-31",
    purger: false,
  };

  it("avant le délai, l’administrateur sait quand purger", () => {
    const etat = delaisCorbeille(supprime, true, "2027-01-10");
    expect(etat.restauration).toContain("31 janvier 2027");
    expect(etat.purge).toContain("après le 31 janvier 2027");
  });

  it("après le délai : plus de restauration, plus d’avertissement si la purge est ouverte", () => {
    const etat = delaisCorbeille({ ...supprime, purger: true }, true, "2027-02-01");
    expect(etat.restauration).toContain("dépassé");
    expect(etat.purge).toBeNull();
  });

  it("un autre compte n’entend pas parler de purge", () => {
    expect(delaisCorbeille(supprime, false, "2027-01-10").purge).toBeNull();
  });
});

describe("liens croisés", () => {
  it("chaque type de cible mène à sa fiche", () => {
    expect(lienCible("activite", "a1")).toBe("/admin/projet/activites/a1");
    expect(lienCible("compteRendu", "r1")).toBe("/admin/projet/reunions/r1");
    expect(lienCible("depense", "d 1")).toBe("/admin/finances/depenses/d%201");
  });

  it("« Documents liés » mène à la fiche du document, qui existe", () => {
    const rendu = renderToStaticMarkup(
      createElement(DocumentsLies, {
        documents: [{ id: "doc1", titre: "Plan fictif", espace: { nom: "Transport" } }],
      }),
    );
    expect(rendu).toContain('href="/admin/documents/fiche/doc1"');
    expect(existsSync("src/app/admin/(espace)/documents/fiche/[id]/page.tsx")).toBe(true);
  });
});
