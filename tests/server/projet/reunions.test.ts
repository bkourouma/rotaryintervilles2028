import {
  administrateur,
  membre,
  pieceJointe,
  responsable,
  sansCommission,
  seConnecter,
  seDeconnecter,
  viderProjet,
} from "./helpers";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/server/db";
import {
  convertirActionEnActivite,
  creerCompteRendu,
  lireCompteRendu,
  listerComptesPresentables,
  listerComptesRendus,
  modifierCompteRendu,
  rouvrirCompteRendu,
  supprimerCompteRendu,
  validerCompteRendu,
} from "@/server/projet/actions/reunions";
import { DROITS_INSUFFISANTS } from "@/server/projet/droits";
import { MESSAGES_COMPTE_RENDU as MESSAGES } from "@/server/projet/reunions/commun";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(viderProjet);

const refus = (message: string, champ = "_global") => ({
  ok: false,
  erreurs: { [champ]: [message] },
});

async function decor() {
  const [chef, collegue, invite, etranger] = [
    await responsable("transport"),
    await membre("transport"),
    await membre("finances"),
    await membre("protocole"),
  ];
  await seConnecter(chef);
  const cree = await creerCompteRendu({
    titre: "Réunion fictive",
    date: "2027-03-10",
    commission: "transport",
    presentIds: [chef.id, invite.id],
    invites: ["Invité Fictif"],
    decisions: ["Décision fictive"],
    actions: [{ libelle: "Action fictive", responsableId: collegue.id, echeance: "2027-04-01" }],
  });
  if (!cree.ok) throw new Error(JSON.stringify(cree.erreurs));
  const { id: actionId } = await db.actionDecidee.findFirstOrThrow();
  return { chef, collegue, invite, etranger, id: cree.id, actionId };
}

describe("validation et verrouillage", () => {
  it("prévient ceux qui peuvent voir, sauf l'auteur, puis verrouille", async () => {
    const { chef, collegue, invite, etranger, id } = await decor();
    await expect(validerCompteRendu(id)).resolves.toEqual({ ok: true, id });
    const prevenus = await db.notification.findMany({ where: { type: "DECISION_REUNION" } });
    // L'invité présent n'est pas de la commission : il ne voit pas le compte rendu.
    expect(prevenus.map((n) => n.compteId)).toEqual([collegue.id]);
    expect([chef.id, invite.id, etranger.id]).not.toContain(prevenus[0].compteId);

    await expect(modifierCompteRendu({ id, titre: "Autre titre" })).resolves.toEqual(
      refus(MESSAGES.VERROUILLE),
    );
    await expect(validerCompteRendu(id)).resolves.toEqual(refus(MESSAGES.DEJA_VALIDE));
    await expect(rouvrirCompteRendu(id)).resolves.toEqual(refus(DROITS_INSUFFISANTS));
    await seConnecter(await administrateur());
    await expect(supprimerCompteRendu(id)).resolves.toEqual(refus(MESSAGES.VERROUILLE));
    await expect(rouvrirCompteRendu(id)).resolves.toEqual({ ok: true, id });
    await expect(modifierCompteRendu({ id, titre: "Autre titre" })).resolves.toEqual({
      ok: true,
      id,
    });
  });
});

describe("conversion d'une action en activité", () => {
  it("exige un compte rendu validé puis ne convertit qu'une fois", async () => {
    const { collegue, id, actionId } = await decor();
    await expect(convertirActionEnActivite({ actionId })).resolves.toEqual(
      refus(MESSAGES.NON_VALIDE),
    );
    await validerCompteRendu(id);
    const resultats = await Promise.all([
      convertirActionEnActivite({ actionId }),
      convertirActionEnActivite({ actionId }),
    ]);
    expect(resultats.filter((r) => r.ok)).toHaveLength(1);
    expect(resultats.filter((r) => !r.ok)).toEqual([refus(MESSAGES.DEJA_CONVERTIE)]);

    const activites = await db.activite.findMany();
    expect(activites).toMatchObject([
      {
        titre: "Action fictive",
        commission: "transport",
        responsableId: collegue.id,
        echeance: "2027-04-01",
      },
    ]);
    await expect(lireCompteRendu(id)).resolves.toMatchObject({
      ok: true,
      compteRendu: {
        actions: [{ convertie: true, peutConvertir: false, activite: { id: activites[0].id } }],
      },
    });
  });

  it("garde le lien à la modification et empêche retrait et suppression", async () => {
    const { id, actionId } = await decor();
    await validerCompteRendu(id);
    await convertirActionEnActivite({ actionId });
    await seConnecter(await administrateur());
    await rouvrirCompteRendu(id);

    await expect(
      modifierCompteRendu({
        id,
        actions: [{ libelle: "Nouvelle" }, { id: actionId, libelle: "Action revue" }],
      }),
    ).resolves.toEqual({ ok: true, id });
    const action = await db.actionDecidee.findUniqueOrThrow({ where: { id: actionId } });
    expect(action).toMatchObject({ libelle: "Action revue", ordre: 1 });
    expect(action.activiteId).not.toBeNull();
    await expect(modifierCompteRendu({ id, actions: [] })).resolves.toEqual(
      refus(MESSAGES.ACTION_CONVERTIE_RETIREE, "actions"),
    );
    await expect(supprimerCompteRendu(id)).resolves.toEqual(refus(MESSAGES.ACTIONS_CONVERTIES));
  });

  it("demande la commission en plénière et refuse une destination non gérée", async () => {
    const { chef, id, actionId } = await decor();
    await validerCompteRendu(id);
    await expect(
      convertirActionEnActivite({ actionId, commission: "protocole", responsableId: null }),
    ).resolves.toEqual(refus(DROITS_INSUFFISANTS));
    await seConnecter(await administrateur());
    const pleniere = await creerCompteRendu({
      titre: "Plénière fictive",
      date: "2027-03-11",
      actions: [{ libelle: "Sans commission" }],
    });
    if (!pleniere.ok) throw new Error("création refusée");
    await validerCompteRendu(pleniere.id);
    const action = await db.actionDecidee.findFirstOrThrow({
      where: { compteRenduId: pleniere.id },
    });
    await expect(convertirActionEnActivite({ actionId: action.id })).resolves.toEqual(
      refus(MESSAGES.COMMISSION_REQUISE, "commission"),
    );
    await seConnecter(chef);
    await expect(
      convertirActionEnActivite({ actionId: action.id, commission: "transport" }),
    ).resolves.toEqual(refus(DROITS_INSUFFISANTS));
    expect(await db.activite.count()).toBe(0);
  });
});

describe("droits, visibilité et saisie", () => {
  it("refuse le membre, cache à l'étranger et refuse sans session", async () => {
    const { collegue, etranger, id, actionId } = await decor();

    await seConnecter(collegue);
    await expect(lireCompteRendu(id)).resolves.toMatchObject({
      ok: true,
      compteRendu: { droits: { modifier: false, valider: false, supprimer: false } },
    });
    for (const resultat of [
      await modifierCompteRendu({ id, titre: "Essai" }),
      await validerCompteRendu(id),
      await supprimerCompteRendu(id),
      await convertirActionEnActivite({ actionId }),
      await listerComptesPresentables({ commission: "transport" }),
      await creerCompteRendu({ titre: "Essai", date: "2027-03-10", commission: "transport" }),
    ]) {
      expect(resultat).toEqual(refus(DROITS_INSUFFISANTS));
    }

    await seConnecter(etranger);
    await expect(lireCompteRendu(id)).resolves.toEqual(await lireCompteRendu("inconnu"));
    await expect(validerCompteRendu(id)).resolves.toEqual(refus(MESSAGES.INTROUVABLE));
    await expect(convertirActionEnActivite({ actionId })).resolves.toEqual(
      refus(MESSAGES.ACTION_INTROUVABLE),
    );
    await expect(listerComptesRendus()).resolves.toMatchObject({
      ok: true,
      comptesRendus: { total: 0, elements: [] },
    });

    seDeconnecter();
    for (const resultat of [
      await listerComptesRendus(),
      await lireCompteRendu(id),
      await validerCompteRendu(id),
      await convertirActionEnActivite({ actionId }),
    ]) {
      expect(resultat.ok).toBe(false);
    }
  });

  it("vérifie la destination d'un changement de commission", async () => {
    const { id } = await decor();
    await expect(modifierCompteRendu({ id, commission: "protocole" })).resolves.toEqual(
      refus(DROITS_INSUFFISANTS),
    );
    await expect(modifierCompteRendu({ id, commission: null })).resolves.toEqual(
      refus(DROITS_INSUFFISANTS),
    );
  });

  it("refuse un lien non http, et la suppression avec pièce jointe", async () => {
    const { id } = await decor();
    await expect(
      modifierCompteRendu({ id, lienVisio: "javascript:alert(1)" }),
    ).resolves.toMatchObject({ ok: false, erreurs: { lienVisio: expect.any(Array) } });
    const admin = await administrateur();
    await pieceJointe({ auteurId: admin.id, compteRenduId: id });
    await seConnecter(admin);
    await expect(supprimerCompteRendu(id)).resolves.toEqual(refus(MESSAGES.PIECES_JOINTES));
    await db.pieceJointe.deleteMany();
    await expect(supprimerCompteRendu(id)).resolves.toEqual({ ok: true });
  });

  it("ouvre la plénière validée à tout compte", async () => {
    await seConnecter(await administrateur());
    const cree = await creerCompteRendu({ titre: "Plénière", date: "2027-03-12" });
    if (!cree.ok) throw new Error("création refusée");
    const autre = await sansCommission();
    await seConnecter(autre);
    await expect(listerComptesRendus()).resolves.toMatchObject({ comptesRendus: { total: 0 } });
    await db.compteRendu.update({ where: { id: cree.id }, data: { statut: "VALIDE" } });
    await expect(listerComptesRendus({ pleniere: true })).resolves.toMatchObject({
      comptesRendus: { total: 1 },
      peutCreerPleniere: false,
    });
  });
});
