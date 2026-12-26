// Dépense payée puis annulée : suivie tant qu'elle n'est pas entièrement remboursée.
import {
  administrateur,
  depense,
  ligneBudget,
  recetteManuelle,
  seConnecter,
  tresorier,
  viderBudget,
} from "./helpers";

import { beforeEach, describe, expect, it, vi } from "vitest";

import * as exportCourant from "@/app/api/budget/export/route";
import {
  lireCompteRenduFinancier,
  lireTableauDeBordBudget,
  lireTresorerie,
} from "@/server/budget/actions/rapports";
import { modifierRecette, saisirRecette, validerRecette } from "@/server/budget/actions/recettes";
import { db } from "@/server/db";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(viderBudget);

const EXCESSIF = { ok: false, erreurs: { montantFcfa: [expect.stringContaining("dépasse")] } };

async function jeu() {
  const admin = await administrateur();
  const caisse = await tresorier();
  const { id: ligneId } = await ligneBudget({ auteurId: caisse.id });
  const { id: depenseId } = await depense({
    ligneId,
    saisieParId: caisse.id,
    libelle: "Dépense fictive annulée",
    montantFcfa: 1000,
    date: "2026-01-05",
    statut: "PAYEE",
    payeeLe: new Date("2026-01-10T12:00:00Z"),
    annuleeLe: new Date("2026-02-01T12:00:00Z"),
    annuleeParId: admin.id,
    motifAnnulation: "Motif fictif",
  });
  await seConnecter(caisse);
  return { admin, caisse, depenseId };
}

type Jeu = Awaited<ReturnType<typeof jeu>>;

const remboursement = ({ depenseId }: Jeu, montantFcfa: number) => ({
  categorieId: "autre",
  libelle: "Remboursement fictif",
  montantFcfa,
  date: "2026-03-01",
  depenseRembourseeId: depenseId,
});

const recette = (j: Jeu, montantFcfa: number, valideur: string | null) =>
  recetteManuelle({
    ...remboursement(j, montantFcfa),
    saisieParId: j.caisse.id,
    ...(valideur && { valideeParId: valideur, valideeLe: new Date() }),
  });

/** Ce que montrent le tableau de bord, le compte rendu, la trésorerie et le CSV. */
async function verifier(rembourse: number, paye: number) {
  const reste = 1000 - rembourse;
  const aSuivre = {
    totalFcfa: reste,
    depenses:
      reste === 0
        ? []
        : [{ montantFcfa: 1000, rembourseFcfa: rembourse, resteARembourserFcfa: reste }],
  };
  expect(await lireTableauDeBordBudget()).toMatchObject({
    depenses: { payeFcfa: paye },
    recettes: { totalFcfa: rembourse },
    soldes: { realiseFcfa: rembourse - paye },
    alertes: { payeesPuisAnnulees: aSuivre },
  });
  expect(await lireCompteRenduFinancier()).toMatchObject({
    compteRendu: { payeesPuisAnnulees: aSuivre },
  });
  expect(await lireTresorerie()).toMatchObject({
    totalEncaissementsFcfa: rembourse,
    totalDecaissementsFcfa: paye,
  });
  const csv = await (await exportCourant.GET()).text();
  const ligne = csv.split("\r\n").find((l) => l.includes("remboursement à suivre"));
  if (reste === 0) expect(ligne).toBeUndefined();
  else expect(ligne).toContain(`"Dépense fictive annulée";;;1000;${reste};${rembourse}`);
}

describe("remboursement d'une dépense payée puis annulée", () => {
  it("sans remboursement validé, ne compte pas la sortie et suit tout le montant", async () => {
    const j = await jeu();
    await recette(j, 400, null);
    await verifier(0, 0);
  });

  it("partiel, en une puis deux recettes : la sortie compte et le reste est suivi", async () => {
    const j = await jeu();
    await recette(j, 300, j.admin.id);
    await verifier(300, 1000);
    await recette(j, 200, j.admin.id);
    await verifier(500, 1000);
  });

  it("ignore un remboursement annulé", async () => {
    const j = await jeu();
    await recette(j, 300, j.admin.id);
    const { id } = await recette(j, 700, j.admin.id);
    await db.recetteManuelle.update({
      where: { id },
      data: { annuleeLe: new Date(), annuleeParId: j.admin.id, motifAnnulation: "Motif fictif" },
    });
    await verifier(300, 1000);
  });

  it("total : la dépense sort de la liste à suivre", async () => {
    const j = await jeu();
    await recette(j, 600, j.admin.id);
    await recette(j, 400, j.admin.id);
    await verifier(1000, 1000);
  });

  it("refuse le trop-perçu à la saisie et à la modification", async () => {
    const j = await jeu();
    expect(await saisirRecette(remboursement(j, 1001))).toMatchObject(EXCESSIF);
    expect(await saisirRecette(remboursement(j, 600))).toMatchObject({ ok: true });
    // Le remboursement en attente compte dans le cumul.
    expect(await saisirRecette(remboursement(j, 401))).toMatchObject(EXCESSIF);
    const second = await saisirRecette(remboursement(j, 400));
    if (!second.ok) throw new Error(JSON.stringify(second.erreurs));
    expect(await modifierRecette({ recetteId: second.id, montantFcfa: 401 })).toMatchObject(
      EXCESSIF,
    );
    expect(await db.recetteManuelle.count()).toBe(2);
  });

  it("refuse de valider un remboursement qui dépasserait le montant", async () => {
    const j = await jeu();
    await recette(j, 700, j.admin.id);
    const { id } = await recette(j, 400, null);
    await seConnecter(j.admin);
    expect(await validerRecette({ recetteId: id })).toMatchObject(EXCESSIF);
  });

  it("ne montre jamais un reste négatif, même sur des données excédentaires", async () => {
    const j = await jeu();
    await recette(j, 700, j.admin.id);
    await recette(j, 700, j.admin.id);
    const tableau = await lireTableauDeBordBudget();
    expect(tableau).toMatchObject({
      alertes: { payeesPuisAnnulees: { totalFcfa: 0, depenses: [] } },
    });
  });
});
