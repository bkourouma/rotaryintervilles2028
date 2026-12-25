import {
  activite,
  administrateur,
  jalon,
  membre,
  profilDe,
  responsable,
  sansCommission,
  seConnecter,
  viderProjet,
} from "./helpers";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/server/db";
import { creerActiviteDans } from "@/server/projet/activites/creation";
import {
  ajouterSousTache,
  changerStatutActivite,
  cocherSousTache,
  creerActivite,
  modifierActivite,
  modifierAvancementActivite,
  ordonnerSousTaches,
  renommerSousTache,
  supprimerSousTache,
} from "@/server/projet/actions/activites";
import { DROITS_INSUFFISANTS } from "@/server/projet/droits";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(viderProjet);

const historique = async (activiteId: string) =>
  (await db.historiqueActivite.findMany({ where: { activiteId } })).map(
    ({ champ, avant, apres, auteurId }) => ({ champ, avant, apres, auteurId }),
  );
const notifications = (compteId: string) =>
  db.notification.findMany({ where: { compteId, type: "ACTIVITE_ATTRIBUEE" } });
const relire = (id: string) => db.activite.findUniqueOrThrow({ where: { id } });
const creee = async (entree: object) => {
  const resultat = await creerActivite(entree);
  if (!resultat.ok) throw new Error(JSON.stringify(resultat.erreurs));
  return resultat.id;
};

describe("cycle de vie et historique", () => {
  it("crée, attribue, journalise et prévient sans prévenir l'auteur", async () => {
    const chef = await responsable("transport");
    const equipier = await membre("transport");
    await seConnecter(chef);
    const id = await creee({
      titre: "Navettes",
      commission: "transport",
      responsableId: equipier.id,
      participantIds: [chef.id],
      etiquettes: ["Bus"],
    });

    expect(await relire(id)).toMatchObject({ statut: "A_FAIRE", auteurId: chef.id });
    expect(await historique(id)).toEqual([
      { champ: "creation", avant: null, apres: "Navettes", auteurId: chef.id },
    ]);
    expect(await notifications(equipier.id)).toHaveLength(1);
    expect(await notifications(chef.id)).toHaveLength(0);
    expect(
      await db.journalAudit.findMany({ where: { acteur: chef.id, cible: id } }),
    ).toMatchObject([{ action: "ACTIVITE_CREEE" }]);
  });

  it("trace chaque champ modifié et ne prévient que les nouveaux affectés", async () => {
    const chef = await responsable("transport");
    const [a, b] = [await membre("transport"), await membre("transport")];
    const { id: jalonId } = await jalon();
    const { id } = await activite({ auteurId: chef.id, responsableId: a.id });
    await seConnecter(chef);

    const saisie = {
      id,
      titre: "Titre revu",
      priorite: "HAUTE",
      echeance: "2027-04-01",
      participantIds: [b.id],
      jalonId,
      etiquettes: ["Été"],
    };
    await expect(modifierActivite(saisie)).resolves.toEqual({ ok: true, id });

    const lignes = await historique(id);
    expect(lignes.map((l) => l.champ).sort()).toEqual(
      ["echeance", "etiquettes", "jalon", "participants", "priorite", "titre"],
    );
    expect(lignes).toContainEqual({
      champ: "priorite",
      avant: "NORMALE",
      apres: "HAUTE",
      auteurId: chef.id,
    });
    expect(await notifications(b.id)).toHaveLength(1);
    expect(await notifications(a.id)).toHaveLength(0);
    // Absent : inchangé. Seconde saisie identique : aucune ligne de plus.
    expect((await relire(id)).responsableId).toBe(a.id);
    await modifierActivite(saisie);
    expect(await historique(id)).toHaveLength(lignes.length);

    await modifierActivite({ id, jalonId: "", echeance: null });
    expect(await relire(id)).toMatchObject({ jalonId: null, echeance: null });
  });

  it("exige un motif pour bloquer, l'efface au déblocage et date la clôture", async () => {
    const chef = await responsable("transport");
    const { id } = await activite({ auteurId: chef.id });
    await seConnecter(chef);

    await expect(changerStatutActivite({ id, statut: "BLOQUEE" })).resolves.toMatchObject({
      ok: false,
      erreurs: { motifBlocage: expect.any(Array) },
    });
    await changerStatutActivite({ id, statut: "BLOQUEE", motifBlocage: "Attente fictive" });
    expect((await relire(id)).motifBlocage).toBe("Attente fictive");

    await changerStatutActivite({ id, statut: "EN_COURS", motifBlocage: "ignoré" });
    expect(await relire(id)).toMatchObject({ motifBlocage: null, clotureeLe: null });
    expect(await historique(id)).toContainEqual({
      champ: "motifBlocage",
      avant: "Attente fictive",
      apres: null,
      auteurId: chef.id,
    });

    await changerStatutActivite({ id, statut: "TERMINEE" });
    expect((await relire(id)).clotureeLe).toBeInstanceOf(Date);
    await changerStatutActivite({ id, statut: "A_FAIRE" });
    expect((await relire(id)).clotureeLe).toBeNull();
  });

  it("laisse un affecté avancer mais ni clore ni modifier", async () => {
    const equipier = await membre("transport");
    const { id } = await activite({ auteurId: equipier.id, responsableId: equipier.id });
    await seConnecter(equipier);

    await expect(modifierAvancementActivite({ id, avancement: "40" })).resolves.toMatchObject({
      ok: true,
    });
    expect((await relire(id)).avancement).toBe(40);
    await expect(changerStatutActivite({ id, statut: "TERMINEE" })).resolves.toEqual({
      ok: false,
      erreurs: { _global: [DROITS_INSUFFISANTS] },
    });
    await expect(modifierActivite({ id, titre: "Autre" })).resolves.toMatchObject({
      ok: false,
    });
  });

  it("contrôle les comptes visés, le jalon, les dates et le déplacement", async () => {
    const admin = await administrateur();
    const equipier = await membre("transport");
    const etranger = await membre("protocole");
    const ancien = await membre("transport", { actif: false });
    const { id: autreJalon } = await jalon({ commission: "protocole" });
    const { id } = await activite({ auteurId: admin.id, responsableId: equipier.id });
    await seConnecter(admin);

    for (const [saisie, champ] of [
      [{ responsableId: etranger.id }, "responsableId"],
      [{ participantIds: [ancien.id] }, "participantIds"],
      [{ jalonId: autreJalon }, "jalonId"],
      [{ dateDebut: "2027-05-02", echeance: "2027-05-01" }, "echeance"],
      [{ commission: "protocole" }, "responsableId"],
    ] as const) {
      const resultat = await modifierActivite({ id, ...saisie });
      expect(resultat.ok ? [] : Object.keys(resultat.erreurs)).toEqual([champ]);
    }
    await expect(
      modifierActivite({ id, commission: "protocole", responsableId: etranger.id }),
    ).resolves.toMatchObject({ ok: true });
  });
});

describe("sous-tâches", () => {
  it("ajoute, renomme, coche, ordonne et supprime, avec historique", async () => {
    const chef = await responsable("transport");
    const equipier = await membre("transport");
    const { id } = await activite({ auteurId: chef.id, responsableId: equipier.id });
    await seConnecter(chef);
    const ajout = async (libelle: string) => {
      const r = await ajouterSousTache({ activiteId: id, libelle });
      if (!r.ok) throw new Error("ajout refusé");
      return r.id;
    };
    const [un, deux] = [await ajout("Un"), await ajout("Deux")];
    await renommerSousTache({ id: un, libelle: "Premier" });

    await expect(ordonnerSousTaches({ activiteId: id, sousTacheIds: [deux] })).resolves.toMatchObject(
      { ok: false, erreurs: { sousTacheIds: expect.any(Array) } },
    );
    await ordonnerSousTaches({ activiteId: id, sousTacheIds: [deux, un] });
    expect(
      (await db.sousTache.findMany({ orderBy: { ordre: "asc" } })).map((s) => s.libelle),
    ).toEqual(["Deux", "Premier"]);

    await seConnecter(equipier);
    await expect(cocherSousTache({ id: un, faite: true })).resolves.toEqual({ ok: true });
    expect(await db.sousTache.findUniqueOrThrow({ where: { id: un } })).toMatchObject({
      faite: true,
      faiteParId: equipier.id,
    });
    await expect(supprimerSousTache(un)).resolves.toMatchObject({ ok: false });
    await expect(ajouterSousTache({ activiteId: id, libelle: "Non" })).resolves.toMatchObject({
      ok: false,
    });

    await seConnecter(chef);
    await supprimerSousTache(deux);
    expect(await db.sousTache.count()).toBe(1);
    const lignes = await historique(id);
    expect(lignes).toHaveLength(6);
    expect(lignes).toContainEqual({
      champ: "sousTaches",
      avant: "À faire : Premier",
      apres: "Faite : Premier",
      auteurId: equipier.id,
    });
  });
});

describe("refus", () => {
  it("sans session, rien n'est écrit", async () => {
    await expect(creerActivite({ titre: "X2", commission: "transport" })).resolves.toMatchObject({
      ok: false,
    });
    await expect(changerStatutActivite({ id: "x", statut: "EN_COURS" })).resolves.toMatchObject({
      ok: false,
    });
    expect(await db.activite.count()).toBe(0);
  });

  it("un membre ne crée pas, un étranger ne distingue pas l'invisible de l'inexistant", async () => {
    const equipier = await membre("transport");
    const { id } = await activite({ auteurId: equipier.id });
    await seConnecter(equipier);
    await expect(creerActivite({ titre: "Non", commission: "transport" })).resolves.toEqual({
      ok: false,
      erreurs: { _global: [DROITS_INSUFFISANTS] },
    });

    await seConnecter(await sansCommission());
    const invisible = await modifierActivite({ id, titre: "Autre" });
    expect(invisible).toMatchObject({ ok: false });
    expect(invisible).toEqual(await modifierActivite({ id: "inconnu", titre: "Autre" }));
  });

  it("creerActiviteDans applique les droits et s'annule avec la transaction", async () => {
    const chef = await profilDe(await responsable("transport"));
    await expect(
      db.$transaction((tx) =>
        creerActiviteDans(tx, chef, { titre: "Ailleurs", commission: "protocole" }),
      ),
    ).rejects.toThrow(DROITS_INSUFFISANTS);
    await expect(
      db.$transaction(async (tx) => {
        await creerActiviteDans(tx, chef, { titre: "Annulée", commission: "transport" });
        throw new Error("annulation");
      }),
    ).rejects.toThrow("annulation");
    expect(await db.activite.count()).toBe(0);
  });
});
