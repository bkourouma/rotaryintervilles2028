// Arrêtés des comptes et réglages du budget : arrêter, consulter, exporter ; dates et
// catégories.
import {
  administrateur,
  seConnecter,
  sansCommission,
  viderBudget,
} from "../../server/budget/helpers";
import { jeuComplet } from "../../server/budget/jeu";

import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as exportArrete from "@/app/api/budget/arretes/[id]/export/route";
import PageArrete from "@/app/admin/(espace)/finances/rapports/arretes/[id]/page";
import { arreter } from "@/app/admin/(espace)/finances/rapports/arretes/actions";
import PageArretes from "@/app/admin/(espace)/finances/rapports/arretes/page";
import {
  changerActivation,
  enregistrerExercice,
} from "@/app/admin/(espace)/finances/reglages/actions";
import PageReglages from "@/app/admin/(espace)/finances/reglages/page";
import {
  lireActivation,
  titreArrete,
  valeursExercice,
} from "@/components/admin/finances/arretes/logique";
import { listerArretes } from "@/server/budget/actions/arretes";
import { lireParametresBudget } from "@/server/budget/actions/parametres";
import { db } from "@/server/db";

vi.mock("next/headers", async () => (await import("../../server/budget/helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/components/admin/BandeauResultat", () => ({ BandeauResultat: () => null }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: vi.fn() }),
  redirect: (adresse: string) => {
    throw new Error(`REDIRECTION ${adresse}`);
  },
  notFound: () => {
    throw new Error("INTROUVABLE");
  },
}));

const rendre = async (page: Promise<unknown>) =>
  renderToStaticMarkup((await page) as ReactNode);
const arrete = (id: string) => rendre(PageArrete({ params: Promise.resolve({ id }) }));
const formulaire = (champs: Record<string, string>) => {
  const donnees = new FormData();
  for (const [nom, valeur] of Object.entries(champs)) donnees.set(nom, valeur);
  return donnees;
};
const redirection = (action: Promise<unknown>) =>
  action.then(
    () => "",
    (erreur: Error) => erreur.message,
  );

beforeEach(viderBudget);

describe("arrêtés", () => {
  it("nomme un arrêté d’après sa date", () => {
    expect(titreArrete({ date: "2027-06-30" })).toContain("30\u00A0juin 2027");
  });

  it("propose d’arrêter à l’administrateur seulement, en prévenant avant", async () => {
    await seConnecter(await administrateur());
    const vue = await rendre(PageArretes());
    expect(vue).toContain("Un arrêté ne se modifie pas");
    expect(vue).toContain("<details");
    await seConnecter(await sansCommission());
    const autre = await rendre(PageArretes());
    expect(autre).not.toContain("<form");
    expect(autre).toContain("Seul un administrateur");
  });

  it("arrête, puis se consulte et s’exporte", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.admin);
    const suite = await redirection(
      arreter({}, formulaire({ date: "2026-12-01", note: "Note fictive", retour: "/admin" })),
    );
    const lus = await listerArretes();
    if (!lus.ok) throw new Error("refus");
    const [{ id }] = lus.arretes;
    expect(suite).toBe(`REDIRECTION /admin/finances/rapports/arretes/${id}`);
    const vue = await arrete(id);
    expect(vue).toContain("Note fictive");
    expect(vue).toContain(`/api/budget/arretes/${id}/export`);
    expect(vue).not.toContain("a été altéré");
    expect(vue).not.toMatch(/Modifier|Supprimer/);
    const reponse = await exportArrete.GET(new Request("http://localhost/"), {
      params: Promise.resolve({ id }),
    });
    expect(reponse.status).toBe(200);
  });

  it("rend les saisies après une date future", async () => {
    await seConnecter(await administrateur());
    const etat = await arreter({}, formulaire({ date: "2040-01-01", note: "Note fictive" }));
    expect(etat.erreurs?.date).toBeDefined();
    expect(etat.valeurs).toEqual({ date: "2040-01-01", note: "Note fictive" });
  });

  it("alerte quand le contenu ne correspond plus à son empreinte", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.admin);
    await redirection(arreter({}, formulaire({ date: "2026-12-01" })));
    const { contenu } = await db.arreteComptes.findFirstOrThrow();
    const copie = await db.arreteComptes.create({
      data: { date: "2026-12-01", contenu, empreinte: "0".repeat(64), creeParId: jeu.admin.id },
    });
    const vue = await arrete(copie.id);
    expect(vue).toContain('role="alert"');
    expect(vue).toContain("a été altéré");
  });

  it("répond introuvable pour un identifiant inconnu", async () => {
    await seConnecter(await sansCommission());
    await expect(arrete("inconnu")).rejects.toThrow("INTROUVABLE");
  });
});

describe("réglages du budget", () => {
  it("préremplit les dates et n’accepte que des valeurs fermées", () => {
    expect(valeursExercice({ dateDebut: "2027-01-01", dateFin: null })).toEqual({
      dateDebut: "2027-01-01",
      dateFin: "",
    });
    expect([lireActivation("oui"), lireActivation("non"), lireActivation("x")]).toEqual([
      true,
      false,
      undefined,
    ]);
  });

  it("enregistre puis efface les dates, désactive sans supprimer", async () => {
    await seConnecter(await administrateur());
    const lire = async () => {
      const lus = await lireParametresBudget();
      if (!lus.ok) throw new Error("refus");
      return lus;
    };
    await redirection(
      enregistrerExercice({}, formulaire({ dateDebut: "2027-01-01", dateFin: "2028-06-30" })),
    );
    expect((await lire()).exercice.dateFin).toBe("2028-06-30");
    expect(await rendre(PageReglages())).toContain('value="2028-06-30"');
    await redirection(enregistrerExercice({}, formulaire({ dateDebut: "", dateFin: "" })));
    expect((await lire()).exercice).toEqual({ dateDebut: null, dateFin: null });

    const avant = (await lire()).categories;
    await redirection(
      changerActivation({}, formulaire({ categorieId: avant[0].id, active: "non" })),
    );
    const apres = (await lire()).categories;
    expect(apres).toHaveLength(avant.length);
    expect(apres[0].active).toBe(false);
    const vue = await rendre(PageReglages());
    expect(vue).toContain("Désactivée");
    expect(vue).toContain("Réactiver");
    expect(vue).toContain("Seuil de seconde approbation");
  });
});
