// Écrans des recettes et vue d’ensemble du budget, sur le jeu fictif du budget : ce que chaque
// compte voit, et une recette saisie comptée seulement après un autre regard.
import {
  previsionRecette,
  recetteManuelle,
  seConnecter,
  viderBudget,
} from "../../server/budget/helpers";
import { jeuComplet } from "../../server/budget/jeu";

import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import PageBudget from "@/app/admin/(espace)/finances/page";
import PageRecettes from "@/app/admin/(espace)/finances/recettes/page";
import { GET as modele } from "@/app/admin/(espace)/finances/recettes/previsions/modele/route";
import PagePrevisions from "@/app/admin/(espace)/finances/recettes/previsions/page";
import {
  importerFichier,
  saisir,
  valider,
} from "@/components/admin/finances/recettes/actions";
import { FAITS_RECETTES } from "@/components/admin/finances/recettes/faits";
import { ListeRecettes } from "@/components/admin/finances/recettes/ListeRecettes";
import { saisiesRecette } from "@/components/admin/finances/recettes/saisies";
import {
  controleValidation,
  lireCible,
  optionsCibles,
  optionsDocuments,
  propositionRemboursement,
  RAISON_DOUBLE_REGARD,
  RAISON_JUSTIFICATIF,
} from "@/components/admin/finances/recettes/logique";
import { consommerTemoin } from "@/components/admin/temoin";
import { lireTableauDeBordBudget } from "@/server/budget/actions/rapports";
import { listerPrevisions } from "@/server/budget/actions/previsions";
import { listerRecettes } from "@/server/budget/actions/recettes";
import { db } from "@/server/db";

vi.mock("next/headers", async () => (await import("../../server/budget/helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// Composant serveur asynchrone : le rendu statique ne sait pas l’attendre.
vi.mock("@/components/admin/BandeauResultat", () => ({ BandeauResultat: () => null }));

type Compte = Parameters<typeof seConnecter>[0];

const texte = (html: string) =>
  html
    .replace(/<[^>]+>/g, "")
    .replace(/&#x27;/g, "'")
    .replace(/[\u00A0\u202F]/g, " ");
const rendre = async (page: Promise<unknown>) =>
  renderToStaticMarkup((await page) as ReactNode);
const budget = () => rendre(PageBudget());
const recettes = () => rendre(PageRecettes({ searchParams: Promise.resolve({}) }));

const formulaire = (champs: Record<string, string>) => {
  const envoi = new FormData();
  for (const [nom, valeur] of Object.entries(champs)) envoi.set(nom, valeur);
  return envoi;
};

async function lue(compte: Compte, libelle: string) {
  await seConnecter(compte);
  const liste = await listerRecettes({ parPage: 100 });
  if (!liste.ok) throw new Error("refus");
  const recette = liste.elements.find((r) => r.libelle === libelle);
  if (!recette) throw new Error("recette absente");
  return recette;
}

async function realise() {
  const tableau = await lireTableauDeBordBudget();
  if (!tableau.ok) throw new Error("refus");
  return tableau.recettes.totalFcfa;
}

beforeEach(viderBudget);

describe("saisie et double regard", () => {
  const saisie = {
    categorieId: "don",
    libelle: "Don fictif à valider",
    montantFcfa: "7000",
    date: "2025-04-10",
    documentId: "",
    retour: "/admin/finances/recettes",
  };

  it("ne compte une recette qu’après validation par un autre habilité", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.caisse);
    const avant = await realise();
    // Une réussite redirige : l’action ne rend pas d’état.
    await expect(saisir({}, formulaire(saisie))).rejects.toThrow("NEXT_REDIRECT");
    expect(await realise()).toBe(avant);

    const mienne = await lue(jeu.caisse, saisie.libelle);
    expect(controleValidation(mienne, true)).toEqual({
      possible: false,
      raison: RAISON_DOUBLE_REGARD,
    });
    const refus = await valider(
      {},
      formulaire({ recetteId: mienne.id, empreinte: mienne.empreinte! }),
    );
    expect(refus.erreurs?._global).toBeDefined();
    expect(await realise()).toBe(avant);

    const autre = await lue(jeu.admin, saisie.libelle);
    expect(controleValidation(autre, true)?.possible).toBe(true);
    await expect(
      valider({}, formulaire({ recetteId: autre.id, empreinte: autre.empreinte! })),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(await realise()).toBe(avant + 7000);
  });

  it("refuse de valider ce qui a changé depuis l’affichage", async () => {
    const jeu = await jeuComplet();
    await recetteManuelle({ saisieParId: jeu.caisse.id, libelle: "Vente fictive modifiée" });
    const affichee = await lue(jeu.admin, "Vente fictive modifiée");
    await db.recetteManuelle.update({ where: { id: affichee.id }, data: { montantFcfa: 1 } });
    const avant = await realise();
    // Refus du moteur : retour à la liste à jour, avec l’annonce.
    await expect(
      valider({}, formulaire({ recetteId: affichee.id, empreinte: affichee.empreinte! })),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(await realise()).toBe(avant);
  });

  it("ne propose pas de valider sans voir le justificatif", () => {
    const droits = { modifier: true, supprimer: true, valider: true, annuler: false };
    const recette = { statut: "EN_ATTENTE" as const, droits, aJustificatif: true, documentId: null };
    expect(controleValidation(recette, true)?.raison).toBe(RAISON_JUSTIFICATIF);
    expect(controleValidation(recette, false)).toBeNull();
    expect(controleValidation({ ...recette, statut: "VALIDEE" }, true)).toBeNull();
  });
});

describe("import des prévisions", () => {
  const envoi = (contenu: string) => {
    const champs = new FormData();
    // Comme à l’écran : un fichier, sans champ `retour`.
    champs.set("fichier", new File([contenu], "previsions.csv", { type: "text/csv" }));
    return champs;
  };
  const total = async () => {
    const lues = await listerPrevisions();
    if (!lues.ok) throw new Error("refus");
    return lues.totalFcfa;
  };

  it("revient aux prévisions avec l’annonce", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.caisse);
    const avant = await total();
    await expect(
      importerFichier({}, envoi("type;cible;libellé;montant prévu\nAUTRE;don;Collecte fictive;1234")),
    ).rejects.toMatchObject({
      digest: expect.stringContaining(";/admin/finances/recettes/previsions;"),
    });
    expect(await total()).toBe(avant + 1234);
    expect(await consommerTemoin(jeu.caisse.id)).toMatchObject({
      fait: FAITS_RECETTES["import-termine"](1, 0),
    });
  });

  it("n’importe rien d’un fichier faux", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.caisse);
    const avant = await total();
    const refus = await importerFichier(
      {},
      envoi("AUTRE;don;Collecte fictive;1234\nMécénat;;;10"),
    );
    expect(Object.keys(refus.erreurs ?? {})).toEqual(["ligne.2"]);
    expect(await total()).toBe(avant);
  });
});

describe("ce que voit chaque compte", () => {
  it("montre au membre les chiffres, sans commandes ni détail par entreprise", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.simple);
    const html = await recettes();
    expect(texte(html)).toContain("460 000 FCFA");
    expect(html).not.toMatch(/Société Fictive|Saisir une recette|Confirmer|\/modifier/);

    const vue = await budget();
    expect(texte(vue)).toContain("987 000 FCFA");
    expect(vue).not.toMatch(/Société Fictive|Saisir le remboursement/);

    const previsions = await rendre(PagePrevisions());
    expect(previsions).not.toMatch(/Ajouter la prévision|type="file"|Supprimer/);
    expect((await modele()).status).toBe(403);
  });

  it("donne le détail à l’habilité sponsoring, les commandes à la trésorerie", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.habilite);
    expect(await recettes()).toContain("Société Fictive Alpha");

    await seConnecter(jeu.caisse);
    const html = await recettes();
    expect(html).not.toContain("Société Fictive");
    expect(html).toContain("Saisir une recette");
    expect(await (await modele()).text()).toContain("type;cible;libellé;montant prévu");
  });
});

describe("vue d’ensemble", () => {
  it("reprend les soldes et les alertes du serveur, et mène aux rubriques", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.caisse);
    const html = await budget();
    const vu = texte(html);
    for (const attendu of [
      "Solde réalisé775 000 FCFA",
      "Solde après engagements525 000 FCFA",
      "Dépenses engagées450 000 FCFA",
      "Dépenses payées212 000 FCFA",
      "Reste à récupérer :50 000 FCFA",
      "Saisir le remboursement",
      "Ligne dépassée",
    ]) {
      expect(vu).toContain(attendu);
    }
    for (const rubrique of ["recettes", "tresorerie", "rapports"]) {
      expect(html).toContain(`href="/admin/finances/${rubrique}"`);
    }
    expect(vu).not.toContain("Total général");
  });

  it("liste une recette annulée, barrée, avec son motif", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.simple);
    const liste = await listerRecettes({ statut: "ANNULEE" });
    if (!liste.ok) throw new Error("refus");
    const html = renderToStaticMarkup(
      createElement(ListeRecettes, { recettes: liste.elements, gere: false, retour: "/" }),
    );
    expect(texte(html)).toMatch(/Annulée par .*Motif : /);
  });

  it("montre le total des prévisions tel quel", async () => {
    const jeu = await jeuComplet();
    await previsionRecette({ montantPrevuFcfa: 1234 });
    await seConnecter(jeu.simple);
    expect(texte(await rendre(PagePrevisions()))).toContain("Total prévu : ");
  });
});

describe("choix du justificatif", () => {
  const aide = async () =>
    (await saisiesRecette()).saisies.find(({ nom }) => nom === "documentId")?.aide;

  it("dit quand seuls les 100 documents les plus récents sont proposés", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.caisse);
    const titre = "Justificatif fictif du plafond";
    const ajouter = (nombre: number) =>
      db.document.createMany({
        data: Array.from({ length: nombre }, () => ({
          titre,
          auteurId: jeu.caisse.id,
          visibilite: "COMITE" as const,
        })),
      });
    try {
      const dejaLa = (await db.document.count()) || 0;
      await ajouter(100 - dejaLa);
      expect(await aide()).not.toContain("sont proposés");
      await ajouter(1);
      expect(await aide()).toContain("Les 100 documents modifiés le plus récemment sont proposés.");
    } finally {
      await db.document.deleteMany({ where: { titre } });
    }
  });
});

describe("logique des formulaires", () => {
  it("traduit le choix d’une recette prévue", () => {
    expect(lireCible("INSCRIPTION:SIMPLE")).toEqual({ type: "INSCRIPTION", formule: "SIMPLE" });
    expect(lireCible("AUTRE:don")).toEqual({ type: "AUTRE", categorieId: "don" });
    expect(lireCible("SPONSORING")).toEqual({ type: "SPONSORING" });
    const cibles = optionsCibles([{ id: "x", libelle: "Fermée", active: false }]);
    expect(cibles.map((c) => c.valeur)).not.toContain("AUTRE:x");
  });

  it("propose le reste à rembourser et garde le justificatif en place", () => {
    expect(
      propositionRemboursement({ depenseId: "d", libelle: "Cars", resteARembourserFcfa: 500 }),
    ).toEqual({
      libelle: "Remboursement\u00A0: Cars",
      montantFcfa: "500",
      depenseRembourseeId: "d",
    });
    expect(optionsDocuments([], "doc")).toEqual([
      { valeur: "doc", libelle: "Justificatif actuel" },
    ]);
  });
});
