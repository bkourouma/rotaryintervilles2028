import {
  activite,
  administrateur,
  jalon,
  membre,
  responsable,
  seConnecter,
  viderProjet,
} from "./helpers";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { feuilleDeRoute } from "@/content/feuilleDeRoute";
import { db } from "@/server/db";
import {
  changerStatutJalon,
  creerJalon,
  initialiserJalons,
  modifierJalon,
  supprimerJalon,
} from "@/server/projet/actions/jalons";
import { DROITS_INSUFFISANTS } from "@/server/projet/droits";
import { assurerJalonsFeuilleDeRoute, lirePeriode } from "@/server/projet/jalons/feuilleDeRoute";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(viderProjet);

const REFUS = { ok: false, erreurs: { _global: [DROITS_INSUFFISANTS] } };

describe("feuille de route", () => {
  it("lit les périodes sans inventer de quantième", () => {
    expect(lirePeriode("28 janvier 2027")).toMatchObject({
      precision: "JOUR",
      echeance: "2027-01-28",
    });
    expect(lirePeriode("février 2028")).toEqual({
      precision: "MOIS",
      echeance: "2028-02",
      periode: null,
    });
    expect(lirePeriode("J+15")).toEqual({
      precision: "SANS_DATE",
      echeance: null,
      periode: "J+15",
    });
  });

  it("ne duplique rien, même en parallèle, et n'écrase pas le comité", async () => {
    await Promise.all([assurerJalonsFeuilleDeRoute(), assurerJalonsFeuilleDeRoute()]);
    expect(await db.jalon.count()).toBe(feuilleDeRoute.length);

    const { id } = await db.jalon.findFirstOrThrow({ where: { periode: "J+15" } });
    await db.jalon.update({ where: { id }, data: { titre: "Titre du comité" } });
    await expect(assurerJalonsFeuilleDeRoute()).resolves.toBe(0);
    expect(await db.jalon.count()).toBe(feuilleDeRoute.length);
    expect((await db.jalon.findUniqueOrThrow({ where: { id } })).titre).toBe("Titre du comité");
  });

  it("réserve l'action à l'administrateur", async () => {
    await expect(initialiserJalons()).resolves.toMatchObject({ ok: false });
    await seConnecter(await responsable("transport"));
    await expect(initialiserJalons()).resolves.toEqual(REFUS);
    expect(await db.jalon.count()).toBe(0);

    const admin = await administrateur();
    await seConnecter(admin);
    await expect(initialiserJalons()).resolves.toEqual({
      ok: true,
      crees: feuilleDeRoute.length,
    });
    await expect(initialiserJalons()).resolves.toEqual({ ok: true, crees: 0 });
    expect(await db.journalAudit.count({ where: { acteur: admin.id } })).toBe(1);
  });
});

describe("gestion", () => {
  it("crée, modifie, change le statut et supprime le jalon de sa commission", async () => {
    await seConnecter(await responsable("transport"));
    const cree = await creerJalon({
      titre: "Devis",
      commission: "transport",
      calendrier: { precision: "MOIS", echeance: "2027-06" },
    });
    if (!cree.ok) throw new Error("création refusée");
    const { id } = cree;

    await modifierJalon({ id, calendrier: { precision: "SANS_DATE", periode: "J+30" } });
    await changerStatutJalon({ id, statut: "ATTEINT" });
    expect(await db.jalon.findUniqueOrThrow({ where: { id } })).toMatchObject({
      titre: "Devis",
      echeance: null,
      periode: "J+30",
      atteintLe: expect.any(Date),
    });
    await changerStatutJalon({ id, statut: "A_VENIR" });
    expect((await db.jalon.findUniqueOrThrow({ where: { id } })).atteintLe).toBeNull();
    await expect(supprimerJalon(id)).resolves.toEqual({ ok: true });
    expect(await db.jalon.count()).toBe(0);
  });

  it("refuse le transversal, une autre commission et un simple membre", async () => {
    const { id } = await jalon();
    const calendrier = { precision: "MOIS", echeance: "2027-06" };
    await seConnecter(await responsable("transport"));
    await expect(creerJalon({ titre: "Global", calendrier })).resolves.toEqual(REFUS);
    await expect(modifierJalon({ id, commission: "transport" })).resolves.toEqual(REFUS);
    await expect(supprimerJalon(id)).resolves.toEqual(REFUS);
    await seConnecter(await membre("transport"));
    await expect(
      creerJalon({ titre: "Non", commission: "transport", calendrier }),
    ).resolves.toEqual(REFUS);
    await expect(changerStatutJalon({ id, statut: "ANNULE" })).resolves.toEqual(REFUS);
  });

  it("protège la feuille de route et les rattachements", async () => {
    const admin = await administrateur();
    const repris = await jalon({ origine: "feuille-de-route:fictif" });
    const occupe = await jalon();
    await activite({ auteurId: admin.id, jalonId: occupe.id });
    await seConnecter(admin);
    await expect(supprimerJalon(repris.id)).resolves.toMatchObject({ ok: false });
    await expect(supprimerJalon(occupe.id)).resolves.toMatchObject({ ok: false });
    await expect(
      modifierJalon({ id: occupe.id, commission: "protocole" }),
    ).resolves.toMatchObject({ ok: false, erreurs: { commission: expect.any(Array) } });
    expect(await db.jalon.count()).toBe(2);
  });
});
