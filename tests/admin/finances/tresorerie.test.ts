// Trésorerie et situation par commission : totaux du serveur tels quels, graphique doublé d’un
// tableau, période lue dans l’adresse.
import { sansCommission, seConnecter, viderBudget } from "../../server/budget/helpers";
import { jeuComplet } from "../../server/budget/jeu";

import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import PageCommissions from "@/app/admin/(espace)/finances/rapports/commissions/page";
import PageTresorerie from "@/app/admin/(espace)/finances/tresorerie/page";
import {
  barres,
  groupesTresorerie,
  libelleMois,
  libellePeriodeMois,
  lirePeriode,
  totalTresorerie,
} from "@/components/admin/finances/tresorerie/logique";
import { etatDepenseSituation } from "@/components/admin/finances/tresorerie/situation";
import { LIBELLES_ETAT_DEPENSE } from "@/components/admin/finances/etat";
import {
  lireSituationCommissions,
  lireTresorerie,
} from "@/server/budget/actions/rapports";

vi.mock("next/headers", async () => (await import("../../server/budget/helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: vi.fn() }),
}));

const texte = (html: string) =>
  html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/[\u00A0\u202F]/g, " ");
const montants = (html: string) =>
  [...texte(html).matchAll(/(-?\d[\d ]*) FCFA/g)].map(([, n]) => Number(n.replace(/ /g, "")));
const tresorerie = async (parametres: Record<string, string> = {}) =>
  renderToStaticMarkup(
    (await PageTresorerie({ searchParams: Promise.resolve(parametres) })) as ReactNode,
  );

beforeEach(viderBudget);

describe("trésorerie", () => {
  it("lit la période sans la juger et nomme les mois", () => {
    expect(lirePeriode({ du: ["2027-03", "2027-04"], au: " 2027-05 " })).toEqual({
      du: "2027-03",
      au: "2027-05",
    });
    expect(libelleMois("2027-03")).toBe("mars\u00A02027");
    expect(libellePeriodeMois({ du: "2027-03", au: "2027-03" })).toContain("Sur le mois de");
  });

  it("mesure les barres sur le plus grand montant, sans barre pour zéro", () => {
    const mois = [
      { mois: "2027-03", encaissementsFcfa: 200, decaissementsFcfa: 0, soldeFcfa: 200 },
      { mois: "2027-04", encaissementsFcfa: 50, decaissementsFcfa: 100, soldeFcfa: 150 },
    ];
    expect(barres({ mois }).map((m) => [m.encaissements, m.decaissements])).toEqual([
      [100, 0],
      [25, 50],
    ]);
  });

  it("affiche les montants du serveur, mois par mois et au total", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.simple);
    const lue = await lireTresorerie({});
    if (!lue.ok) throw new Error("refus");
    const html = await tresorerie();
    expect(groupesTresorerie(lue)[0].lignes).toHaveLength(lue.mois.length);
    expect(totalTresorerie(lue).cellules).toEqual([
      { montantFcfa: lue.totalEncaissementsFcfa },
      { montantFcfa: lue.totalDecaissementsFcfa },
      { montantFcfa: lue.soldeClotureFcfa },
    ]);
    const [table] = /<table.*<\/table>/s.exec(html) ?? [""];
    expect(montants(table)).toEqual([
      lue.soldeOuvertureFcfa,
      ...lue.mois.flatMap((m) => [m.encaissementsFcfa, m.decaissementsFcfa, m.soldeFcfa]),
      lue.totalEncaissementsFcfa,
      lue.totalDecaissementsFcfa,
      lue.soldeClotureFcfa,
    ]);
    expect(html).toContain('aria-hidden="true"');
  });

  it("garde le formulaire et explique une période refusée", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.simple);
    const html = await tresorerie({ du: "2027-05", au: "2027-03" });
    expect(html).toContain('role="alert"');
    expect(texte(html)).toContain("La date de fin doit suivre la date de début.");
    expect(html).not.toContain("<table");
    expect(html).toContain('name="du"');
  });

  it("montre un état vide avec une première action", async () => {
    await seConnecter(await sansCommission());
    const html = await tresorerie();
    expect(texte(html)).toContain("Aucune opération pour l’instant");
    expect(html).toContain('href="/admin/finances"');
  });
});

describe("situation par commission", () => {
  it("dit l’annulation avant le statut", () => {
    expect(etatDepenseSituation({ annulee: true, statut: "PAYEE", validee: true })).toBe("annulee");
    expect(etatDepenseSituation({ annulee: false, statut: "ENGAGEE", validee: false })).toBe(
      "attente",
    );
    const seconde = { annulee: false, statut: "ENGAGEE", validee: false, administrateurRequis: true } as const;
    expect(etatDepenseSituation(seconde)).toBe("seconde");
    expect(LIBELLES_ETAT_DEPENSE.seconde).toBe(
      "En attente de la seconde approbation (administrateur)",
    );
  });

  it("montre les totaux du serveur et un lien vers chaque dépense", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.simple);
    const lue = await lireSituationCommissions();
    if (!lue.ok) throw new Error("refus");
    const html = renderToStaticMarkup((await PageCommissions()) as ReactNode);
    const [total] = /<dl.*?<\/dl>/s.exec(html) ?? [""];
    const { prevuFcfa, engageFcfa, payeFcfa, resteFcfa } = lue.total;
    expect(montants(total)).toEqual([prevuFcfa, engageFcfa, payeFcfa, resteFcfa]);
    expect(html).toContain(`/admin/finances/depenses/${jeu.perdue.id}`);
    expect(html).toContain("/admin/finances/commissions/gala-restauration");
    expect(texte(html)).toContain("Dépassement");
    expect(texte(html)).toContain("Sans budget");
  });
});
