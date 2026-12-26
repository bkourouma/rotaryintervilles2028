// Lecture des vues contre le vrai moteur, au-delà d’une page de 100 ; droits des jalons.
import {
  activite,
  administrateur,
  jalon,
  membre,
  profilDe,
  responsable,
  seConnecter,
  viderProjet,
} from "../../server/projet/helpers";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { lireEcran } from "@/components/admin/projet/activites/donnees";
import type { Filtres } from "@/components/admin/projet/activites/filtres";
import { COOKIE_FILTRES, ecrireFiltres } from "@/components/admin/projet/activites/memoriser";
import { lireActivitesDesJalons } from "@/components/admin/projet/jalons/activites";
import { db } from "@/server/db";
import * as actions from "@/server/projet/actions/lectures";

vi.mock("next/headers", async () => (await import("../../server/projet/helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/projet/actions/lectures", { spy: true });

beforeEach(async () => {
  await viderProjet();
  vi.clearAllMocks();
});

async function retenir(compte: { id: string }, filtres: Filtres) {
  const { cookies } = await import("next/headers");
  (await cookies()).set(COOKIE_FILTRES, ecrireFiltres(compte.id, filtres));
}

async function semer(auteurId: string, nombre: number) {
  await db.activite.createMany({
    data: Array.from({ length: nombre }, (_, rang) => ({
      auteurId,
      titre: `Essai ${rang}`,
      commission: rang % 2 ? "transport" : "finances",
      statut: rang % 5 === 0 ? ("TERMINEE" as const) : ("A_FAIRE" as const),
      echeance: rang % 3 === 0 ? null : rang % 3 === 1 ? "2020-02-01" : "2039-02-01",
      description: rang % 4 === 0 ? null : "salle",
    })),
  });
}

/** Ce que le moteur rend, toutes pages lues. */
async function duMoteur(filtres: object): Promise<string[]> {
  const ids: string[] = [];
  for (let page = 1, pages = 1; page <= pages; page += 1) {
    const lot = await actions.rechercherActivites({ ...filtres, page, parPage: 100 });
    if (!lot.ok) throw new Error("lecture refusée");
    pages = lot.pages;
    ids.push(...lot.elements.map(({ id }) => id));
  }
  return ids;
}

describe("lecture des vues", () => {
  it("lit la liste d’un seul tenant", async () => {
    const compte = await administrateur();
    await semer(compte.id, 12);
    await seConnecter(compte);
    await retenir(compte, { statut: "A_FAIRE" });
    expect((await lireEcran()).plafondAtteint).toBe(false);
    expect(actions.listerActivitesVisibles).toHaveBeenCalledTimes(1);
    expect(actions.lireTableauCommission).not.toHaveBeenCalled();
  });

  it("rend au-delà de 100 la même chose que le moteur, dans le même ordre", async () => {
    const compte = await administrateur();
    await semer(compte.id, 230);
    await seConnecter(compte);
    const cas: Filtres[] = [
      {},
      { commission: "transport", echeanceDu: "2021-01-01" },
      { enRetard: true, echeanceAu: "2030-01-01", priorite: "NORMALE" },
      { texte: "salle" },
    ];
    for (const filtres of cas) {
      await retenir(compte, filtres);
      vi.clearAllMocks();
      const ecran = await lireEcran();
      // Une lecture ; une seconde avec un texte, que seul le moteur sait chercher.
      expect(actions.listerActivitesVisibles).toHaveBeenCalledTimes(filtres.texte ? 2 : 1);
      expect(ecran.visibles).toBe(230);
      expect(ecran.activites.map(({ id }) => id)).toEqual(await duMoteur(filtres));
    }
  });

  it("« période » ne garde que mes activités ouvertes de cette période", async () => {
    const compte = await membre("transport");
    const miennes = { auteurId: compte.id, responsableId: compte.id };
    const retard = await activite({ ...miennes, echeance: "2020-02-01" });
    await activite({ ...miennes, echeance: "2020-02-01", statut: "TERMINEE" });
    await activite({ ...miennes });
    await activite({ auteurId: compte.id, echeance: "2020-02-01" });
    await seConnecter(compte);
    await retenir(compte, { personne: compte.id, periode: "retard" });
    expect((await lireEcran()).activites.map(({ id }) => id)).toEqual([retard.id]);
  });
});

describe("activités des jalons", () => {
  it("ne sortent que pour les commissions visibles d’un compte actif", async () => {
    const auteur = await administrateur();
    const { id: jalonId } = await jalon();
    const { id } = await activite({ auteurId: auteur.id, jalonId, commission: "transport" });
    const lire = async (compte: { id: string }) =>
      (await lireActivitesDesJalons(await profilDe(compte))).map((a) => a.id);

    expect(await lire(await membre("transport"))).toEqual([id]);
    expect(await lire(await responsable("finances"))).toEqual([]);
    expect(await lire(await membre("finances"))).toEqual([]);
    expect(await lire(await responsable("transport", { actif: false }))).toEqual([]);
    expect(await lire(await administrateur({ actif: false }))).toEqual([]);
  });
});
