import { seConnecter, viderBudget } from "./helpers";
import { jeuComplet } from "./jeu";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as exportArrete from "@/app/api/budget/arretes/[id]/export/route";
import { arreterComptes, lireArrete, listerArretes } from "@/server/budget/actions/arretes";
import { saisirRecette } from "@/server/budget/actions/recettes";
import { lireTableauDeBordBudget, lireTresorerie } from "@/server/budget/actions/rapports";
import { db } from "@/server/db";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const maintenant = (instant: string) => vi.setSystemTime(new Date(instant));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  maintenant("2027-09-01T10:00:00Z");
  await viderBudget();
});
afterEach(() => {
  vi.useRealTimers();
});

async function arreter(date: string, note?: string) {
  const resultat = await arreterComptes({ date, note });
  if (!resultat.ok) throw new Error(JSON.stringify(resultat.erreurs));
  return resultat.id;
}

const telecharger = (id: string) =>
  exportArrete.GET(new Request("http://localhost"), { params: Promise.resolve({ id }) });

describe("arrêté des comptes", () => {
  it("fige les opérations datées jusqu'au jour dit, et ne bouge plus", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.admin);
    const id = await arreter("2027-04-30", "Note fictive");
    const lu = await lireArrete({ arreteId: id });
    if (!lu.ok) throw new Error("refus");
    expect(lu).toMatchObject({ date: "2027-04-30", note: "Note fictive", integre: true });
    expect(lu.compteRendu).toMatchObject({
      jusquAu: "2027-04-30",
      // Dossiers 245 000, club 200 000, sponsor Bêta 60 000.
      recettes: { totalFcfa: 505_000, sponsoring: { totalFcfa: 60_000 } },
      // A, B et C existent ; R et F sont postérieures.
      depenses: { total: { engageFcfa: 300_000, payeFcfa: 200_000, annuleFcfa: 80_000 } },
      payeesPuisAnnulees: { totalFcfa: 50_000 },
      // Le solde de la trésorerie à fin avril.
      resultat: { realiseFcfa: 305_000, apresEngagementsFcfa: 205_000 },
    });

    await db.recetteManuelle.create({
      data: {
        categorieId: "don",
        libelle: "Saisie tardive",
        montantFcfa: 7,
        date: "2027-04-01",
        saisieParId: jeu.caisse.id,
        valideeParId: jeu.admin.id,
      },
    });
    const relu = await lireArrete({ arreteId: id });
    expect(relu.ok && relu.compteRendu.recettes.totalFcfa).toBe(505_000);
  });

  it("ne se modifie pas, même hors de l'application (déclencheur)", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.admin);
    const id = await arreter("2027-04-30");
    await expect(
      db.arreteComptes.update({ where: { id }, data: { contenu: "{}" } }),
    ).rejects.toThrow();
    await expect(
      db.$executeRawUnsafe(`UPDATE "ArreteComptes" SET "note" = 'x'`),
    ).rejects.toThrow(/ne peut pas être modifié/);
    expect((await db.arreteComptes.findUniqueOrThrow({ where: { id } })).note).toBeNull();
  });

  it("ne se supprime ni ne se remplace, même hors de l'application (déclencheurs)", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.admin);
    const id = await arreter("2027-04-30");
    const avant = await db.arreteComptes.findMany();

    await expect(db.arreteComptes.delete({ where: { id } })).rejects.toThrow();
    await expect(db.arreteComptes.deleteMany()).rejects.toThrow();
    await expect(
      db.$executeRaw`DELETE FROM "ArreteComptes" WHERE "id" = ${id}`,
    ).rejects.toThrow(/ne peut pas être supprimé/);
    for (const remplacement of ["INSERT OR REPLACE", "REPLACE", "INSERT OR IGNORE"]) {
      await expect(
        db.$executeRawUnsafe(
          `${remplacement} INTO "ArreteComptes" ("id", "date", "contenu", "empreinte", "creeParId")
           VALUES (?, '2027-04-30', '{}', 'x', ?)`,
          id,
          jeu.admin.id,
        ),
      ).rejects.toThrow(/ne peut pas être remplacé/);
    }
    // Le rowid de l'arrêté existant, avec un nouvel id : refusé aussi.
    const [{ rowid }] = await db.$queryRaw<{ rowid: bigint }[]>`
      SELECT "rowid" FROM "ArreteComptes" WHERE "id" = ${id}`;
    await expect(
      db.$executeRawUnsafe(
        `INSERT OR REPLACE INTO "ArreteComptes" ("rowid", "id", "date", "contenu", "empreinte", "creeParId")
         VALUES (?, 'arrete-de-remplacement', '2027-04-30', '{}', 'x', ?)`,
        rowid,
        jeu.admin.id,
      ),
    ).rejects.toThrow(/ne peut pas être remplacé/);
    expect(await db.arreteComptes.findMany()).toEqual(avant);

    // Un nouvel arrêté reste possible, et le vidage des tests rend les déclencheurs.
    await arreter("2027-05-31");
    expect(await db.arreteComptes.count()).toBe(2);
    await viderBudget();
    expect(await db.arreteComptes.count()).toBe(0);
    const declencheurs = await db.$queryRaw`
      SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'ArreteComptes'`;
    expect(declencheurs).toHaveLength(3);
  });

  it("refuse une date future et tout compte non administrateur", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.admin);
    expect(await arreterComptes({ date: "2027-09-02" })).toMatchObject({
      ok: false,
      erreurs: { date: [expect.stringContaining("futur")] },
    });
    for (const compte of [jeu.caisse, jeu.habilite, jeu.simple]) {
      await seConnecter(compte);
      expect(await arreterComptes({ date: "2027-04-30" })).toMatchObject({ ok: false });
    }
    expect(await db.arreteComptes.count()).toBe(0);
  });

  it("filtre le détail du sponsoring à la lecture, selon le compte du moment", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.admin);
    const id = await arreter("2027-09-01");
    expect((await db.arreteComptes.findUniqueOrThrow({ where: { id } })).contenu).toContain(
      "Société Fictive Alpha",
    );

    await seConnecter(jeu.habilite);
    expect(JSON.stringify(await lireArrete({ arreteId: id }))).toContain("Société Fictive Alpha");
    expect(await (await telecharger(id)).text()).toContain("Société Fictive Alpha");

    await db.compteComite.update({ where: { id: jeu.habilite.id }, data: { sponsoring: false } });
    const lu = await lireArrete({ arreteId: id });
    if (!lu.ok) throw new Error("refus");
    expect(Object.keys(lu.compteRendu.recettes.sponsoring)).toEqual(["totalFcfa"]);
    expect(Object.keys(lu.compteRendu.horsTresorerie.apportsEnNature)).toEqual(["totalFcfa"]);
    expect(JSON.stringify([lu, await listerArretes()])).not.toMatch(/Société Fictive|parEntreprise/);
    const reponse = await telecharger(id);
    expect(reponse.headers.get("cache-control")).toBe("private, no-store");
    expect(await reponse.text()).not.toContain("Société Fictive");
    expect((await telecharger("inconnu")).status).toBe(404);
  });

  it("signale sur chaque rapport ce qui est postérieur au dernier arrêté", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.admin);
    const id = await arreter("2027-09-01");
    const mention = { dernierArrete: { id, date: "2027-09-01" } };
    expect(await lireTableauDeBordBudget()).toMatchObject({
      ...mention,
      posterieurAuDernierArrete: false,
    });
    expect(await lireTresorerie({ du: "2027-03", au: "2027-08" })).toMatchObject({
      posterieurAuDernierArrete: false,
    });
    // La période déborde la date arrêtée.
    expect(await lireTresorerie({ du: "2027-03", au: "2027-10" })).toMatchObject({
      posterieurAuDernierArrete: true,
    });

    // Une écriture antidatée, enregistrée après l'arrêté.
    maintenant("2027-09-01T11:00:00Z");
    await saisirRecette({
      categorieId: "don",
      libelle: "Don fictif antidaté",
      montantFcfa: 100,
      date: "2027-04-01",
    });
    expect(await lireTableauDeBordBudget()).toMatchObject({
      ...mention,
      posterieurAuDernierArrete: true,
    });
  });

  it("n'est ni lisible ni exportable sans session", async () => {
    const jeu = await jeuComplet();
    await seConnecter(jeu.admin);
    const id = await arreter("2027-04-30");
    (await import("./helpers")).seDeconnecter();
    const refus = { ok: false, erreurs: { _global: ["Accès refusé."] } };
    expect(await lireArrete({ arreteId: id })).toEqual(refus);
    expect(await listerArretes()).toEqual(refus);
    expect(await arreterComptes({ date: "2027-04-30" })).toEqual(refus);
    expect((await telecharger(id)).status).toBe(401);
  });
});
