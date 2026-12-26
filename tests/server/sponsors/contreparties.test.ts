import {
  contrepartie,
  document,
  engagement,
  entreprise,
  habiliteSponsoring,
  pieceSponsor,
  responsable,
  sansCommission,
  seConnecter,
  seDeconnecter,
  tresorier,
  viderSponsors,
} from "./helpers";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { formatsPartenariat } from "@/content/partenariat";
import { db } from "@/server/db";
import { ajouterJours, aujourdhui } from "@/server/projet/dates";
import * as actions from "@/server/sponsors/actions/contreparties";
import { MESSAGES_CONTREPARTIE } from "@/server/sponsors/contreparties";
import { contrepartiesTypes } from "@/server/sponsors/contreparties/types";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(viderSponsors);

const HIER = ajouterJours(aujourdhui(), -1);

async function preparer() {
  const moi = await habiliteSponsoring();
  const societe = await entreprise({ creeParId: moi.id });
  return { moi, societe };
}

describe("contreparties", () => {
  it("refuse toute action et toute lecture sans habilitation, sans aucune donnée", async () => {
    const { societe } = await preparer();
    const { id } = await contrepartie({ entrepriseId: societe.id });
    const appels = () => [
      actions.listerContreparties(societe.id),
      actions.ajouterContrepartie({ entrepriseId: societe.id, libelle: "Libellé fictif" }),
      actions.ajouterContrepartiesTypes({ entrepriseId: societe.id, libelles: ["Signalétique"] }),
      actions.modifierContrepartie({ id, statut: "FAITE" }),
      actions.supprimerContrepartie(id),
    ];
    const comptes = [
      null,
      await tresorier(),
      await sansCommission(),
      await responsable("sponsoring-partenariats"),
    ];
    for (const compte of comptes) {
      if (compte) await seConnecter(compte);
      else seDeconnecter();
      for (const resultat of await Promise.all(appels())) {
        expect(resultat.ok).toBe(false);
        expect(Object.keys(resultat).sort()).toEqual(["erreurs", "ok"]);
      }
    }
    expect(await db.contrepartieSponsor.findMany()).toMatchObject([{ statut: "A_FAIRE" }]);
  });

  it("ajoute, avance, signale le retard et supprime", async () => {
    const { moi, societe } = await preparer();
    const { id: documentId } = await document({ auteurId: moi.id });
    await seConnecter(moi);
    const cree = await actions.ajouterContrepartie({
      entrepriseId: societe.id,
      libelle: "Libellé fictif",
      echeance: HIER,
      responsableId: moi.id,
      documentId,
    });
    if (!cree.ok) throw new Error("refusé");
    await expect(actions.listerContreparties(societe.id)).resolves.toMatchObject({
      ok: true,
      contreparties: [
        {
          statut: "A_FAIRE",
          enRetard: true,
          responsable: { id: moi.id },
          preuves: [],
          reference: { id: documentId },
          permissions: { modifiable: true, supprimable: true },
        },
      ],
      propositions: [],
    });
    await actions.modifierContrepartie({ id: cree.id, statut: "FAITE", responsableId: "" });
    await expect(actions.listerContreparties(societe.id)).resolves.toMatchObject({
      contreparties: [
        { statut: "FAITE", enRetard: false, responsable: null, echeance: HIER },
      ],
    });
    await expect(actions.supprimerContrepartie(cree.id)).resolves.toMatchObject({ ok: true });
    await expect(actions.supprimerContrepartie(cree.id)).resolves.toMatchObject({ ok: false });
  });

  it("montre les preuves non retirées, et ne supprime plus une fiche qui en a eu", async () => {
    const { moi, societe } = await preparer();
    const { id: contrepartieId } = await contrepartie({ entrepriseId: societe.id });
    const piece = await pieceSponsor({ contrepartieId, auteurId: moi.id });
    await seConnecter(moi);
    const lister = async () => {
      const liste = await actions.listerContreparties(societe.id);
      if (!liste.ok) throw new Error("refusé");
      return liste.contreparties[0];
    };
    const lue = await lister();
    expect(lue.preuves).toStrictEqual([
      {
        id: piece.id,
        nomOrigine: "justificatif-fictif.pdf",
        typeMime: "application/pdf",
        tailleOctets: 1024,
        deposeePar: moi.nom,
        deposeeLe: piece.createdAt.toISOString(),
        retirable: true,
      },
    ]);

    await db.pieceSponsor.update({
      where: { id: piece.id },
      data: { retireeLe: new Date(), retireeParId: moi.id },
    });
    expect(await lister()).toMatchObject({
      preuves: [],
      permissions: { modifiable: true, supprimable: false },
    });
    await expect(actions.supprimerContrepartie(contrepartieId)).resolves.toEqual({
      ok: false,
      erreurs: { _global: [MESSAGES_CONTREPARTIE.AVEC_PREUVE] },
    });
  });

  it("reste non supprimable quand toutes ses preuves ont été retirées", async () => {
    const { moi, societe } = await preparer();
    const { id: contrepartieId } = await contrepartie({ entrepriseId: societe.id });
    for (let i = 0; i < 2; i += 1) {
      await pieceSponsor({
        contrepartieId,
        auteurId: moi.id,
        retireeLe: new Date(),
        retireeParId: moi.id,
      });
    }
    await seConnecter(moi);
    expect(await actions.listerContreparties(societe.id)).toMatchObject({
      contreparties: [{ preuves: [], permissions: { supprimable: false } }],
    });
    await expect(actions.supprimerContrepartie(contrepartieId)).resolves.toMatchObject({
      ok: false,
    });
    expect(await db.contrepartieSponsor.count()).toBe(1);
  });

  it("refuse un responsable sans accès et un document invisible", async () => {
    const { moi, societe } = await preparer();
    const autre = await sansCommission();
    const cache = await document({ auteurId: autre.id, visibilite: "RESTREINT" });
    const { id } = await contrepartie({ entrepriseId: societe.id });
    await seConnecter(moi);
    for (const responsableId of [autre.id, (await tresorier()).id]) {
      await expect(
        actions.modifierContrepartie({ id, responsableId }),
      ).resolves.toMatchObject({ ok: false, erreurs: { responsableId: expect.any(Array) } });
    }
    await expect(
      actions.ajouterContrepartie({
        entrepriseId: societe.id,
        libelle: "Libellé fictif",
        documentId: cache.id,
      }),
    ).resolves.toMatchObject({ ok: false, erreurs: { documentId: expect.any(Array) } });
    expect(await db.contrepartieSponsor.count()).toBe(1);
  });

  it("propose les types du format, sans rien d'autre ni doublon", async () => {
    const { moi, societe } = await preparer();
    await engagement({ entrepriseId: societe.id, format: "PARTENARIAT_EVENEMENT" });
    await seConnecter(moi);
    const types = contrepartiesTypes("PARTENARIAT_EVENEMENT");
    expect(types[0]).toBe(formatsPartenariat[0].description);
    expect(types).toContain("Signalétique");
    expect(contrepartiesTypes("STAND_VILLAGE")).toHaveLength(1);
    expect(contrepartiesTypes("AUTRE")).toEqual([]);

    const choix = { entrepriseId: societe.id, libelles: ["Signalétique"] };
    await expect(actions.ajouterContrepartiesTypes(choix)).resolves.toMatchObject({
      ok: true,
      ajoutees: 1,
    });
    await expect(actions.ajouterContrepartiesTypes(choix)).resolves.toMatchObject({
      ajoutees: 0,
    });
    await expect(
      actions.ajouterContrepartiesTypes({ ...choix, libelles: ["Libellé inventé"] }),
    ).resolves.toMatchObject({ ok: false });
    const liste = await actions.listerContreparties(societe.id);
    if (!liste.ok) throw new Error("refusé");
    expect(liste.propositions).toEqual(types.filter((t) => t !== "Signalétique"));
  });
});
