import {
  administrateur,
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
  versement,
  versementValide,
  viderSponsors,
} from "./helpers";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/server/db";
import { ajouterJours, aujourdhui } from "@/server/projet/dates";
import * as actions from "@/server/sponsors/actions/engagements";
import { MESSAGES_VERSEMENT } from "@/server/sponsors/engagements";
import { totaliser } from "@/server/sponsors/engagements/totaux";
import { RECEPTION_FUTURE } from "@/server/sponsors/validation/engagements";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(viderSponsors);

const HIER = ajouterJours(aujourdhui(), -1);

async function preparer() {
  const saisisseur = await habiliteSponsoring();
  const valideur = await habiliteSponsoring({ nom: "Second Habilité Fictif" });
  const admin = await administrateur();
  const societe = await entreprise({ creeParId: saisisseur.id, etape: "CONFIRME" });
  await engagement({ entrepriseId: societe.id, montantPromisFcfa: 1000 });
  return { saisisseur, valideur, admin, societe };
}

const reception = (id: string, documentId?: string | null) => ({
  id,
  montantRecuFcfa: 400,
  dateReception: HIER,
  moyen: "VIREMENT",
  documentId,
});

const suivi = async (entrepriseId: string) => {
  const resultat = await actions.lireEngagementSponsor(entrepriseId);
  if (!resultat.ok) throw new Error(JSON.stringify(resultat.erreurs));
  return resultat;
};

describe("accès", () => {
  it("refuse toute action et toute lecture sans habilitation, sans aucune donnée", async () => {
    const { societe, saisisseur } = await preparer();
    const { id } = await versement({ entrepriseId: societe.id });
    const appels = () => [
      actions.lireEngagementSponsor(societe.id),
      actions.definirEngagementSponsor({
        entrepriseId: societe.id,
        format: "STAND_VILLAGE",
        nature: "NUMERAIRE",
        montantPromisFcfa: 5,
      }),
      actions.supprimerEngagementSponsor(societe.id),
      actions.planifierVersement({
        entrepriseId: societe.id,
        montantAttenduFcfa: 5,
        datePrevue: "2027-01-01",
      }),
      actions.modifierVersement({ id, montantAttenduFcfa: 5 }),
      actions.supprimerVersement(id),
      actions.saisirReceptionVersement(reception(id)),
      actions.validerVersement(id),
      actions.annulerVersement({ id, motif: "Motif fictif" }),
    ];
    const comptes = [
      null,
      await tresorier(),
      await sansCommission(),
      await responsable("sponsoring-partenariats"),
      await habiliteSponsoring({ actif: false }),
    ];
    for (const compte of comptes) {
      if (compte?.actif) await seConnecter(compte);
      else seDeconnecter();
      for (const resultat of await Promise.all(appels())) {
        expect(resultat.ok).toBe(false);
        expect(Object.keys(resultat).sort()).toEqual(["erreurs", "ok"]);
      }
    }
    expect(await db.versementSponsor.count()).toBe(1);
    await seConnecter(saisisseur);
    expect((await suivi(societe.id)).totaux.promisFcfa).toBe(1000);
  });
});

describe("engagement", () => {
  it("exige les champs de la nature et du format", async () => {
    const { saisisseur, societe } = await preparer();
    await seConnecter(saisisseur);
    const resultat = await actions.definirEngagementSponsor({
      entrepriseId: societe.id,
      format: "AUTRE",
      nature: "EN_NATURE",
    });
    expect(resultat).toMatchObject({ ok: false });
    expect(Object.keys(!resultat.ok ? resultat.erreurs : {}).sort()).toEqual([
      "description",
      "libelleAutre",
      "valeurEstimeeFcfa",
    ]);
  });

  it("remplace l'engagement, et refuse nature ou suppression tant que des versements comptent", async () => {
    const { saisisseur, societe } = await preparer();
    await seConnecter(saisisseur);
    const { id } = await versement({ entrepriseId: societe.id });
    const enNature = {
      entrepriseId: societe.id,
      format: "STAND_VILLAGE",
      nature: "EN_NATURE",
      description: "Apport fictif",
      valeurEstimeeFcfa: "2 000",
      montantPromisFcfa: 999,
    };
    await expect(actions.definirEngagementSponsor(enNature)).resolves.toMatchObject({ ok: false });
    await expect(actions.supprimerEngagementSponsor(societe.id)).resolves.toMatchObject({
      ok: false,
    });
    await expect(actions.supprimerVersement(id)).resolves.toMatchObject({ ok: true });
    await expect(actions.definirEngagementSponsor(enNature)).resolves.toMatchObject({ ok: true });
    const lu = await suivi(societe.id);
    expect(lu.engagement).toMatchObject({
      nature: "EN_NATURE",
      montantPromisFcfa: null,
      valeurEstimeeFcfa: 2000,
    });
    expect(lu.totaux.promisFcfa).toBe(0);
    await expect(
      actions.planifierVersement({
        entrepriseId: societe.id,
        montantAttenduFcfa: 5,
        datePrevue: "2027-01-01",
      }),
    ).resolves.toMatchObject({ ok: false });
    await expect(actions.supprimerEngagementSponsor(societe.id)).resolves.toMatchObject({
      ok: true,
    });
    expect((await suivi(societe.id)).engagement).toBeNull();
  });
});

describe("versements", () => {
  it("suit l'échéancier : attendu, reçu, validé, puis annulé par un administrateur", async () => {
    const { saisisseur, valideur, admin, societe } = await preparer();
    await seConnecter(saisisseur);
    const cree = await actions.planifierVersement({
      entrepriseId: societe.id,
      montantAttenduFcfa: 600,
      datePrevue: HIER,
    });
    if (!cree.ok) throw new Error("refusé");
    const { id } = cree;
    await expect(
      actions.modifierVersement({ id, montantAttenduFcfa: 650 }),
    ).resolves.toMatchObject({ ok: true });
    expect((await suivi(societe.id)).versements[0]).toMatchObject({
      montantAttenduFcfa: 650,
      datePrevue: HIER,
      etat: "ATTENDU",
      enRetard: true,
    });
    await expect(actions.validerVersement(id)).resolves.toMatchObject({ ok: false });

    await expect(actions.saisirReceptionVersement(reception(id))).resolves.toMatchObject({
      ok: true,
    });
    await pieceSponsor({ versementId: id, auteurId: saisisseur.id });
    let lu = await suivi(societe.id);
    expect(lu.totaux).toEqual({
      promisFcfa: 1000,
      encaisseFcfa: 0,
      enAttenteFcfa: 400,
      resteFcfa: 1000,
    });
    expect(lu.versements[0].permissions.validable).toBe(false);
    // Jamais celui qui a saisi.
    await expect(actions.validerVersement(id)).resolves.toMatchObject({ ok: false });

    await seConnecter(valideur);
    expect((await suivi(societe.id)).versements[0].permissions.validable).toBe(true);
    await expect(actions.validerVersement(id)).resolves.toMatchObject({ ok: true });
    lu = await suivi(societe.id);
    expect(lu.totaux).toEqual({
      promisFcfa: 1000,
      encaisseFcfa: 400,
      enAttenteFcfa: 0,
      resteFcfa: 600,
    });

    // Validé : plus rien ne le modifie, même l'administrateur.
    await seConnecter(admin);
    for (const resultat of [
      await actions.modifierVersement({ id, montantAttenduFcfa: 1 }),
      await actions.saisirReceptionVersement(reception(id)),
      await actions.supprimerVersement(id),
      await actions.validerVersement(id),
    ]) {
      expect(resultat.ok).toBe(false);
    }

    await seConnecter(valideur);
    await expect(
      actions.annulerVersement({ id, motif: "Motif fictif" }),
    ).resolves.toMatchObject({ ok: false });
    await seConnecter(admin);
    await expect(actions.annulerVersement({ id, motif: "" })).resolves.toMatchObject({
      ok: false,
    });
    await expect(
      actions.annulerVersement({ id, motif: "Motif fictif" }),
    ).resolves.toMatchObject({ ok: true });
    await expect(
      actions.annulerVersement({ id, motif: "Motif fictif" }),
    ).resolves.toMatchObject({ ok: false });
    lu = await suivi(societe.id);
    expect(lu.versements[0]).toMatchObject({ etat: "ANNULE", motifAnnulation: "Motif fictif" });
    expect(lu.totaux).toMatchObject({ encaisseFcfa: 0, enAttenteFcfa: 0, resteFcfa: 1000 });

    const journal = await db.journalAudit.findMany();
    expect(JSON.stringify(journal)).not.toMatch(/Motif fictif|Société Fictive/u);
    // Le montant se cherche hors identifiants et horodatages, qui peuvent le contenir par hasard.
    expect(JSON.stringify(journal.map(({ action, details }) => [action, details]))).not.toContain(
      "400",
    );
  });

  it("interdit la validation à tout compte ayant un jour modifié la réception", async () => {
    const { saisisseur, valideur, admin, societe } = await preparer();
    const { id } = await versement({ entrepriseId: societe.id });
    await seConnecter(saisisseur);
    await actions.saisirReceptionVersement(reception(id));
    await pieceSponsor({ versementId: id, auteurId: saisisseur.id });
    await seConnecter(valideur);
    await actions.saisirReceptionVersement(reception(id));
    await seConnecter(admin);
    await actions.saisirReceptionVersement(reception(id));
    // `valideur` n'est plus le dernier modificateur, mais il l'a été.
    for (const compte of [saisisseur, valideur, admin]) {
      await seConnecter(compte);
      await expect(actions.validerVersement(id)).resolves.toMatchObject({ ok: false });
    }
    await seConnecter(await administrateur());
    await expect(actions.validerVersement(id)).resolves.toMatchObject({ ok: true });
  });

  it("exige pour valider un justificatif non retiré : un document cité ne suffit pas", async () => {
    const { saisisseur, valideur, societe } = await preparer();
    const { id } = await versement({ entrepriseId: societe.id });
    const { id: documentId } = await document({
      auteurId: saisisseur.id,
      visibilite: "RESTREINT",
      acces: [saisisseur.id, valideur.id],
    });
    await seConnecter(saisisseur);
    await expect(
      actions.saisirReceptionVersement(reception(id, documentId)),
    ).resolves.toMatchObject({ ok: true });
    await pieceSponsor({
      versementId: id,
      auteurId: saisisseur.id,
      retireeLe: new Date(),
      retireeParId: saisisseur.id,
    });

    await seConnecter(valideur);
    expect((await suivi(societe.id)).versements[0]).toMatchObject({
      justificatifs: [],
      reference: { id: documentId },
    });
    const refus = { ok: false, erreurs: { _global: [MESSAGES_VERSEMENT.JUSTIFICATIF_OBLIGATOIRE] } };
    expect(refus.erreurs._global[0]).toContain("ne vaut pas justificatif");
    await expect(actions.validerVersement(id)).resolves.toEqual(refus);

    await pieceSponsor({ versementId: id, auteurId: saisisseur.id });
    await expect(actions.validerVersement(id)).resolves.toMatchObject({ ok: true });
  });

  it("cite tout document visible du compte, et n'en donne le titre qu'à qui le voit", async () => {
    const { saisisseur, valideur, admin, societe } = await preparer();
    const { id } = await versement({ entrepriseId: societe.id });
    const cache = await document({ auteurId: admin.id, visibilite: "RESTREINT" });
    const commun = await document({ auteurId: admin.id });
    const nomme = await document({
      auteurId: admin.id,
      titre: "SECRET",
      visibilite: "RESTREINT",
      acces: [saisisseur.id],
    });
    await seConnecter(saisisseur);
    await expect(
      actions.saisirReceptionVersement(reception(id, cache.id)),
    ).resolves.toMatchObject({ ok: false, erreurs: { documentId: expect.any(Array) } });
    for (const autre of [commun, nomme]) {
      await expect(
        actions.saisirReceptionVersement(reception(id, autre.id)),
      ).resolves.toMatchObject({ ok: true });
    }
    expect((await suivi(societe.id)).versements[0].reference).toEqual({
      id: nomme.id,
      titre: "SECRET",
    });

    await seConnecter(valideur);
    const lu = await suivi(societe.id);
    expect(lu.versements[0]).toMatchObject({ referencePresente: true, reference: null });
    expect(JSON.stringify(lu)).not.toContain("SECRET");
  });

  it("ne supprime pas un versement qui a eu un justificatif, même retiré", async () => {
    const { saisisseur, societe } = await preparer();
    const { id } = await versement({ entrepriseId: societe.id });
    await seConnecter(saisisseur);
    expect((await suivi(societe.id)).versements[0].permissions.supprimable).toBe(true);
    await pieceSponsor({
      versementId: id,
      auteurId: saisisseur.id,
      retireeLe: new Date(),
      retireeParId: saisisseur.id,
    });
    expect((await suivi(societe.id)).versements[0].permissions).toMatchObject({
      modifiable: true,
      supprimable: false,
    });
    await expect(actions.supprimerVersement(id)).resolves.toEqual({
      ok: false,
      erreurs: { _global: [MESSAGES_VERSEMENT.AVEC_JUSTIFICATIF] },
    });
    expect(await db.versementSponsor.count()).toBe(1);
  });

  it("refuse une réception datée du futur", async () => {
    const { saisisseur, societe } = await preparer();
    const { id } = await versement({ entrepriseId: societe.id });
    await seConnecter(saisisseur);
    await expect(
      actions.saisirReceptionVersement({
        ...reception(id),
        dateReception: ajouterJours(aujourdhui(), 1),
      }),
    ).resolves.toMatchObject({ ok: false, erreurs: { dateReception: [RECEPTION_FUTURE] } });
  });

  it("annule un versement non validé avec justificatif : historique, totaux, immuabilité", async () => {
    const { saisisseur, admin, societe } = await preparer();
    const { id } = await versement({ entrepriseId: societe.id });
    await seConnecter(saisisseur);
    await actions.saisirReceptionVersement(reception(id));
    await pieceSponsor({ versementId: id, auteurId: saisisseur.id });
    const annulation = { id, motif: "Motif fictif" };

    for (const compte of [null, saisisseur, await tresorier()]) {
      if (compte) await seConnecter(compte);
      else seDeconnecter();
      await expect(actions.annulerVersement(annulation)).resolves.toMatchObject({ ok: false });
    }
    await seConnecter(admin);
    await expect(actions.annulerVersement({ id })).resolves.toMatchObject({
      ok: false,
      erreurs: { motif: expect.any(Array) },
    });
    expect((await suivi(societe.id)).versements[0].permissions.annulable).toBe(true);
    await expect(actions.annulerVersement(annulation)).resolves.toMatchObject({ ok: true });

    const lu = await suivi(societe.id);
    expect(lu.versements[0]).toMatchObject({
      etat: "ANNULE",
      annulePar: admin.nom,
      annuleLe: expect.any(String),
      motifAnnulation: "Motif fictif",
      permissions: {
        modifiable: false,
        supprimable: false,
        validable: false,
        annulable: false,
      },
    });
    expect(lu.versements[0].justificatifs).toHaveLength(1);
    expect(lu.totaux).toMatchObject({ encaisseFcfa: 0, enAttenteFcfa: 0, resteFcfa: 1000 });

    const refus = { ok: false, erreurs: { _global: [MESSAGES_VERSEMENT.ANNULE] } };
    for (const resultat of [
      await actions.modifierVersement({ id, montantAttenduFcfa: 1 }),
      await actions.saisirReceptionVersement(reception(id)),
      await actions.validerVersement(id),
      await actions.supprimerVersement(id),
      await actions.annulerVersement(annulation),
    ]) {
      expect(resultat).toEqual(refus);
    }
    expect(await db.versementSponsor.count()).toBe(1);
    expect(JSON.stringify(await db.journalAudit.findMany())).not.toContain("Motif fictif");
  });

  it("annule un versement attendu : l'engagement passe en nature ou se supprime", async () => {
    const { admin, societe } = await preparer();
    const { id } = await versement({ entrepriseId: societe.id });
    await seConnecter(admin);
    await expect(
      actions.annulerVersement({ id, motif: "Motif fictif" }),
    ).resolves.toMatchObject({ ok: true });
    await expect(
      actions.definirEngagementSponsor({
        entrepriseId: societe.id,
        format: "STAND_VILLAGE",
        nature: "EN_NATURE",
        description: "Apport fictif",
        valeurEstimeeFcfa: 2000,
      }),
    ).resolves.toMatchObject({ ok: true });
    await expect(actions.supprimerEngagementSponsor(societe.id)).resolves.toMatchObject({
      ok: true,
    });
    expect((await suivi(societe.id)).versements[0].etat).toBe("ANNULE");
  });

  it("additionne : validé encaissé, saisi en attente, annulé nulle part", async () => {
    const { saisisseur, valideur, societe } = await preparer();
    const base = {
      entrepriseId: societe.id,
      recuSaisiParId: saisisseur.id,
      valideParId: valideur.id,
    };
    await versementValide({ ...base, montantAttenduFcfa: 700 });
    await versementValide({ ...base, montantAttenduFcfa: 500 });
    await versementValide({ ...base, montantAttenduFcfa: 900, annuleLe: new Date() });
    await versement({ entrepriseId: societe.id, montantAttenduFcfa: 50 });
    await seConnecter(saisisseur);
    // Trop-perçu : le reste devient négatif.
    expect((await suivi(societe.id)).totaux).toEqual({
      promisFcfa: 1000,
      encaisseFcfa: 1200,
      enAttenteFcfa: 0,
      resteFcfa: -200,
    });
    expect(totaliser(10, [])).toMatchObject({ encaisseFcfa: 0, resteFcfa: 10 });
  });
});

describe("état lu à l'écran (empreinte)", () => {
  const REFUS = { ok: false, erreurs: { _global: [MESSAGES_VERSEMENT.MODIFIE] } };

  async function recu() {
    const jeu = await preparer();
    await seConnecter(jeu.saisisseur);
    const { id } = await versement({ entrepriseId: jeu.societe.id });
    await actions.saisirReceptionVersement(reception(id));
    await pieceSponsor({ versementId: id, auteurId: jeu.saisisseur.id });
    await seConnecter(jeu.valideur);
    const lire = async () => (await suivi(jeu.societe.id)).versements[0].empreinte;
    return { ...jeu, id, lire };
  }

  it.each([
    [
      "la réception a changé",
      async (id: string) => {
        await db.versementSponsor.update({ where: { id }, data: { montantRecuFcfa: 401 } });
      },
    ],
    [
      "un justificatif a été ajouté",
      async (id: string, auteurId: string) => {
        await pieceSponsor({ versementId: id, auteurId });
      },
    ],
  ])("refuse la validation et l'annulation si %s", async (_, changer) => {
    const { id, lire, saisisseur, admin } = await recu();
    const empreinte = await lire();
    await changer(id, saisisseur.id);
    expect(await lire()).not.toBe(empreinte);
    await expect(actions.validerVersement(id, empreinte)).resolves.toEqual(REFUS);
    await seConnecter(admin);
    await expect(
      actions.annulerVersement({ id, motif: "Motif fictif", empreinte }),
    ).resolves.toEqual(REFUS);
    expect(await db.versementSponsor.findUniqueOrThrow({ where: { id } })).toMatchObject({
      valideParId: null,
      annuleLe: null,
    });
  });

  it("accepte l'empreinte à jour, et ne contrôle rien sans empreinte", async () => {
    const { id, lire, admin } = await recu();
    await expect(actions.validerVersement(id, await lire())).resolves.toEqual({ ok: true, id });
    await seConnecter(admin);
    await expect(
      actions.annulerVersement({ id, motif: "Motif fictif", empreinte: await lire() }),
    ).resolves.toEqual({ ok: true, id });
  });

  it("de deux validations simultanées avec la même empreinte, une seule réussit", async () => {
    const { id, lire } = await recu();
    const empreinte = await lire();
    const issues = await Promise.all([
      actions.validerVersement(id, empreinte),
      actions.validerVersement(id, empreinte),
    ]);
    expect(issues.filter((issue) => issue.ok)).toEqual([{ ok: true, id }]);
    expect(issues.filter((issue) => !issue.ok)).toEqual([REFUS]);
  });

  it("sans empreinte, valide comme avant, même après un changement", async () => {
    const { id } = await recu();
    await db.versementSponsor.update({ where: { id }, data: { montantRecuFcfa: 401 } });
    await expect(actions.validerVersement(id)).resolves.toEqual({ ok: true, id });
  });
});
