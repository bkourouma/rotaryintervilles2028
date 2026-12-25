import {
  administrateur,
  compte,
  membre,
  responsable,
  sansCommission,
  seConnecter,
  seDeconnecter,
  viderProjet,
} from "./helpers";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/server/db";
import {
  accorderTresorerie,
  ajouterAppartenance,
  changerRoleCommission,
  lireCommissions,
  lireMonProfilProjet,
  listerComptesProjet,
  retirerAppartenance,
  retirerTresorerie,
} from "@/server/projet/actions/appartenances";
import { MESSAGES_APPARTENANCE as MESSAGES } from "@/server/projet/appartenances";
import { DROITS_INSUFFISANTS } from "@/server/projet/droits";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(viderProjet);

const refus = (message: string, champ = "_global") => ({
  ok: false,
  erreurs: { [champ]: [message] },
});

describe("appartenances et trésorerie", () => {
  it("laisse l'administrateur gérer, et journalise avec son identifiant", async () => {
    const admin = await administrateur();
    const { id: compteId } = await sansCommission();
    await seConnecter(admin);
    const cible = { compteId, commission: "transport" };

    await expect(ajouterAppartenance(cible)).resolves.toEqual({ ok: true });
    await expect(ajouterAppartenance(cible)).resolves.toEqual(
      refus(MESSAGES.DEJA_MEMBRE, "commission"),
    );
    await expect(ajouterAppartenance({ compteId, commission: "finances" })).resolves.toEqual({
      ok: true,
    });
    await expect(changerRoleCommission({ ...cible, role: "RESPONSABLE" })).resolves.toEqual({
      ok: true,
    });
    await expect(accorderTresorerie(compteId)).resolves.toEqual({ ok: true });
    await expect(accorderTresorerie(compteId)).resolves.toEqual({ ok: true });
    await expect(retirerTresorerie(compteId)).resolves.toEqual({ ok: true });
    await expect(retirerAppartenance(cible)).resolves.toEqual({ ok: true });
    await expect(retirerAppartenance(cible)).resolves.toEqual(
      refus(MESSAGES.NON_MEMBRE, "commission"),
    );
    await expect(accorderTresorerie("inconnu")).resolves.toEqual(
      refus(MESSAGES.COMPTE_INTROUVABLE, "compteId"),
    );

    const journal = await db.journalAudit.findMany({ where: { cible: compteId } });
    expect(journal.map((l) => l.action).sort()).toEqual([
      "APPARTENANCE_AJOUTEE",
      "APPARTENANCE_AJOUTEE",
      "APPARTENANCE_MODIFIEE",
      "APPARTENANCE_RETIREE",
      "TRESORERIE_ACCORDEE",
      "TRESORERIE_RETIREE",
    ]);
    expect(new Set(journal.map((l) => l.acteur))).toEqual(new Set([admin.id]));
  });

  it("n'ajoute rien à un compte désactivé", async () => {
    const { id: compteId } = await compte({ actif: false });
    await seConnecter(await administrateur());
    for (const resultat of [
      await ajouterAppartenance({ compteId, commission: "transport" }),
      await accorderTresorerie(compteId),
    ]) {
      expect(resultat).toEqual(refus(MESSAGES.COMPTE_DESACTIVE, "compteId"));
    }
  });

  it("refuse tout autre compte et l'appel sans session", async () => {
    const chef = await responsable("transport");
    const cible = { compteId: chef.id, commission: "finances" };
    const ecritures = () =>
      Promise.all([
        ajouterAppartenance(cible),
        changerRoleCommission({ ...cible, role: "MEMBRE" }),
        retirerAppartenance(cible),
        accorderTresorerie(chef.id),
        retirerTresorerie(chef.id),
        listerComptesProjet(),
      ]);

    await seConnecter(chef);
    for (const resultat of await ecritures()) {
      expect(resultat).toEqual(refus(DROITS_INSUFFISANTS));
    }
    seDeconnecter();
    for (const resultat of [
      ...(await ecritures()),
      await lireCommissions(),
      await lireMonProfilProjet(),
    ]) {
      expect(resultat.ok).toBe(false);
    }
    expect(await db.appartenanceCommission.count()).toBe(1);
  });

  it("montre les membres sans adresse, sauf à l'administrateur", async () => {
    const chef = await responsable("transport", { nom: "Zoé Fictive" });
    const collegue = await membre("transport", { nom: "Ali Fictif" });
    await membre("transport", { actif: false });
    await membre("finances");

    await seConnecter(collegue);
    const vue = await lireCommissions();
    if (!vue.ok) throw new Error("lecture refusée");
    expect(vue.commissions).toHaveLength(13);
    expect(vue.commissions.find((c) => c.id === "finances")?.membres).toBeNull();
    expect(vue.commissions.find((c) => c.id === "transport")?.membres).toEqual([
      { compteId: chef.id, nom: "Zoé Fictive", role: "RESPONSABLE" },
      { compteId: collegue.id, nom: "Ali Fictif", role: "MEMBRE" },
    ]);
    expect(JSON.stringify(vue)).not.toContain("@");
    await expect(lireMonProfilProjet()).resolves.toMatchObject({
      profil: { tresorerie: false, appartenances: [{ nomCommission: "Transport" }] },
    });

    await seConnecter(await administrateur());
    const complete = await lireCommissions();
    expect(JSON.stringify(complete)).toContain("@example.test");
    await expect(listerComptesProjet()).resolves.toMatchObject({ ok: true });
    expect(JSON.stringify(await listerComptesProjet())).not.toMatch(/empreinte|sel"/i);
  });
});
