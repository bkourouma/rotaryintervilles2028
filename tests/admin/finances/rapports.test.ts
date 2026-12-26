// Compte rendu à l’écran et sur le papier, sur le jeu fictif du budget : mêmes totaux que le
// serveur et que le CSV, aucun nom d’entreprise pour un compte non habilité.
import { seConnecter, viderBudget } from "../../server/budget/helpers";
import { jeuComplet } from "../../server/budget/jeu";

import { readFileSync } from "node:fs";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as exportCourant from "@/app/api/budget/export/route";
import PageCompteRendu from "@/app/admin/(espace)/finances/rapports/page";
import {
  BoutonImprimer,
  EnTeteImpression,
} from "@/components/admin/finances/rapports/Impression";
import { espacer } from "@/components/ui/Texte.typo";
import {
  estVide,
  groupesDepenses,
  groupesRecettes,
  libellePeriode,
  mentionArrete,
} from "@/components/admin/finances/rapports/presentation";
import { SousNavigationRapports } from "@/components/admin/finances/rapports/SousNavigation";
import { VueCompteRendu } from "@/components/admin/finances/rapports/VueCompteRendu";
import { evenement } from "@/content/evenement";
import { lireCompteRenduFinancier } from "@/server/budget/actions/rapports";
import type { CompteRendu } from "@/server/budget/calcul/compte-rendu";
import { lireCsv } from "@/server/projet/budget/csv";

vi.mock("next/headers", async () => (await import("../../server/budget/helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

type Compte = Parameters<typeof seConnecter>[0];

const texte = (html: string) =>
  html
    .replace(/<[^>]+>/g, "")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&");
const page = async () => renderToStaticMarkup((await PageCompteRendu()) as ReactNode);
const montants = (html: string) =>
  [...texte(html).matchAll(/(-?\d[\d\u00A0\u202F]*)\u00A0FCFA/g)].map(([, n]) =>
    Number(n.replace(/[\u00A0\u202F]/g, "")),
  );

/** Montants de chaque ligne des tableaux, par section puis par libellé. */
function lignesAffichees(html: string): Map<string, number[]> {
  const lues = new Map<string, number[]>();
  for (const [, id, section] of html.matchAll(
    /<section aria-labelledby="compte-rendu-([\w-]+)"[^>]*>(.*?)<\/section>/gs,
  )) {
    // Seul le premier tableau de la section : « Payées puis annulées » est lu à part.
    const [premier] = section.split("compte-rendu-a-suivre");
    for (const [, rangee] of premier.matchAll(/<tr[^>]*>(.*?)<\/tr>/gs)) {
      const libelle = /<th[^>]*><span[^>]*>([^<]*)/.exec(rangee);
      if (libelle) lues.set(`${id}/${texte(libelle[1])}`, montants(rangee));
    }
  }
  return lues;
}

async function rendreEtExporter(compte: Compte) {
  await seConnecter(compte);
  const html = await page();
  const csv = lireCsv(await (await exportCourant.GET()).text()).map(({ cellules }) => cellules);
  return { html, csv };
}

async function compteRenduDe(compte: Compte): Promise<CompteRendu> {
  await seConnecter(compte);
  const lu = await lireCompteRenduFinancier();
  if (!lu.ok) throw new Error("refus");
  return lu.compteRendu;
}

beforeEach(viderBudget);

describe("concordance avec le serveur et le CSV", () => {
  it("montre chaque montant du CSV sur la ligne du même nom", async () => {
    const jeu = await jeuComplet();
    const { html, csv } = await rendreEtExporter(jeu.habilite);
    const vues = lignesAffichees(html);
    const nombres = (cellules: string[]) => cellules.slice(3).filter(Boolean).map(Number);

    const lignes = csv.slice(1);
    expect(lignes.length).toBeGreaterThan(20);
    for (const cellules of lignes) {
      const [rubrique, categorie, libelle] = cellules;
      const attendus = nombres(cellules);
      let cle: string;
      if (rubrique === "Recettes") {
        cle = `recettes/${categorie === "Total" ? "Total des recettes" : libelle}`;
      } else if (rubrique === "Détail du sponsoring") {
        cle = `recettes/${libelle}`;
      } else if (rubrique === "Dépenses") {
        cle = `depenses/${categorie === "Total" ? "Total des dépenses" : libelle}`;
      } else if (rubrique === "Hors trésorerie") {
        const total = categorie.startsWith("Encaissé")
          ? "Encaissé sur des dossiers annulés"
          : "Apports en nature";
        cle = `hors-tresorerie/${libelle === "Total" ? total : libelle}`;
      } else {
        // Résultat et remboursements à suivre : contrôlés ci-dessous.
        expect(["Résultat", "Payée puis annulée : remboursement à suivre"]).toContain(rubrique);
        for (const n of attendus) expect(montants(html)).toContain(n);
        continue;
      }
      expect([cle, vues.get(cle)]).toEqual([cle, attendus]);
    }
  });

  it("donne le résultat dans l’ordre du calcul, valeurs du serveur", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.simple);
    const [resultat] = /<dl.*?<\/dl>/s.exec(await page()) ?? [""];
    expect(montants(resultat)).toEqual([987_000, 212_000, 775_000, 250_000, 525_000]);
  });

  it("ne recalcule rien : un total du serveur s’affiche tel quel, même s’il surprend", async () => {
    const jeu = await jeuComplet();
    const cr = structuredClone(await compteRenduDe(jeu.simple));
    cr.prevuRealise.totalRealiseFcfa = 111_111;
    cr.depenses.total.engageFcfa = 222_222;
    cr.depenses.commissions[0].payeFcfa = 333_333;
    cr.resultat.realiseFcfa = -444_444;
    const vus = montants(renderToStaticMarkup(createElement(VueCompteRendu, { compteRendu: cr })));
    expect(vus).toEqual(expect.arrayContaining([111_111, 222_222, 333_333, -444_444]));
  });
});

describe("détail par entreprise", () => {
  it("n’apparaît pas pour un membre ni pour la trésorerie, le total reste", async () => {
    const jeu = await jeuComplet();
    for (const compte of [jeu.simple, jeu.caisse]) {
      const { html } = await rendreEtExporter(compte);
      expect(html).not.toMatch(/Société Fictive|nomme des entreprises/);
      const vues = lignesAffichees(html);
      expect(vues.get("recettes/Sponsoring")).toEqual([920_000, 460_000]);
      expect(vues.get("hors-tresorerie/Apports en nature")).toEqual([250_000]);
    }
  });

  it("apparaît pour un habilité et un administrateur, avec sa réserve", async () => {
    const jeu = await jeuComplet();
    for (const compte of [jeu.habilite, jeu.admin]) {
      const { html } = await rendreEtExporter(compte);
      expect(lignesAffichees(html).get("recettes/Société Fictive Alpha")).toEqual([400_000]);
      expect(html).toContain("nomme des entreprises");
    }
  });
});

describe("présentation", () => {
  it("signale les dépassements en toutes lettres, ligne par ligne", async () => {
    const jeu = await jeuComplet();
    const groupes = groupesDepenses(await compteRenduDe(jeu.simple));
    expect(groupes.flatMap((g) => g.lignes.map((l) => [l.libelle, l.alerte]))).toEqual([
      ["Cars fictifs", undefined],
      ["Repas fictif", "Dépassement"],
    ]);
  });

  it("n’invente ni prévu par groupe ni taux sans prévision", async () => {
    const jeu = await jeuComplet();
    const [inscriptions, cotisations] = groupesRecettes(await compteRenduDe(jeu.simple));
    expect(inscriptions.cellules).toEqual([
      { texte: "Par formule" },
      { montantFcfa: 245_000 },
      null,
    ]);
    expect(inscriptions.lignes[1].cellules[2]).toBeNull();
    expect(cotisations.cellules[2]).toEqual({ texte: "50\u00A0%" });
  });

  it("dit la période et la place par rapport au dernier arrêté, sans promettre l’identité", () => {
    expect(libellePeriode({ jusquAu: null })).toContain("à ce jour");
    expect(libellePeriode({ jusquAu: "2027-07-01" })).toBe(
      "Opérations datées jusqu’au 1er\u00A0juillet 2027 inclus.",
    );
    const dernierArrete = { id: "a", date: "2027-06-30", le: new Date("2027-07-02T09:00:00Z") };
    const mention = (posterieurAuDernierArrete: boolean) =>
      mentionArrete({ dernierArrete, posterieurAuDernierArrete });
    expect(mention(true)).toMatch(/^Postérieur au dernier arrêté.*30\u00A0juin 2027/);
    expect(mention(false)).toMatch(/^Dernier arrêté.*30\u00A0juin 2027\. Aucune opération/);
    expect(mentionArrete({ dernierArrete: null, posterieurAuDernierArrete: false })).toContain(
      "pas encore été arrêtés",
    );
  });

  it("montre un état vide, sans export ni feuille, quand rien n’est enregistré", async () => {
    const jeu = await jeuComplet();
    const plein = await compteRenduDe(jeu.simple);
    expect(estVide(plein)).toBe(false);
    await viderBudget();
    const { administrateur } = await import("../../server/budget/helpers");
    const admin = await administrateur();
    expect(estVide(await compteRenduDe(admin))).toBe(true);
    const html = await page();
    expect(html).toContain("Rien à présenter pour l’instant");
    expect(html).not.toContain("/api/budget/export");
  });
});

describe("page et impression", () => {
  it("n’a qu’un h1, des identifiants uniques et des titres h2 puis h3", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.simple);
    const html = await page();
    expect(html.match(/<h1/g)).toHaveLength(1);
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const [, id] of html.matchAll(/aria-labelledby="([^"]+)"/g)) expect(ids).toContain(id);
    expect(html).toContain('href="/api/budget/export"');
    const [courant] = html.match(/<a[^>]*aria-current="page"[^>]*>/) ?? [""];
    expect(courant).toContain('href="/admin/finances/rapports"');
  });

  it("porte sur le papier l’intitulé de l’événement et la date d’édition, à l’heure de Daloa", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-09-01T10:05:00Z"));
    try {
      const html = texte(
        renderToStaticMarkup(createElement(EnTeteImpression, { titre: "Titre", detail: "Détail" })),
      );
      expect(html).toContain(espacer(evenement.nom));
      expect(html).toContain("Édité le 1er\u00A0septembre 2027 à\u00A010\u00A0h\u00A005");
    } finally {
      vi.useRealTimers();
    }
  });

  it("ne rend le bouton d’impression qu’avec JavaScript", () => {
    expect(renderToStaticMarkup(createElement(BoutonImprimer))).toBe("");
  });

  it("mène aux trois rapports et marque le courant", () => {
    const html = renderToStaticMarkup(createElement(SousNavigationRapports, { courant: "arretes" }));
    expect(html.match(/<li/g)).toHaveLength(3);
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
  });

  it("limite la feuille d’impression aux pages qui portent le compte rendu", () => {
    const css = readFileSync(
      "src/components/admin/finances/rapports/Impression.module.css",
      "utf8",
    ).replace(/\/\*.*?\*\//gs, "");
    const selecteurs = [...css.matchAll(/([^{};]+)\{/g)]
      .flatMap(([, liste]) => liste.split(","))
      .map((s) => s.trim())
      .filter((s) => !s.startsWith("@"));
    expect(selecteurs.length).toBeGreaterThan(10);
    for (const s of selecteurs) expect(s).toMatch(/^(:root|body):has\(\.feuille\)|^\.enTete/);
  });
});
