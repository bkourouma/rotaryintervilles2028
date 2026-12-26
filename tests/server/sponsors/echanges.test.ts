import {
  administrateur,
  echange,
  entreprise,
  habiliteSponsoring,
  responsable,
  sansCommission,
  seConnecter,
  seDeconnecter,
  tresorier,
  viderSponsors,
} from "./helpers";

import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/sponsors/rappels/route";
import { db } from "@/server/db";
import { ajouterJours, aujourdhui, formaterJour } from "@/server/projet/dates";
import * as actions from "@/server/sponsors/actions/echanges";
import { emettreRelances } from "@/server/sponsors/echanges/relances";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(viderSponsors);
afterEach(() => vi.unstubAllEnvs());

const dans = (jours: number) => ajouterJours(aujourdhui(), jours);

async function preparer() {
  const porteur = await habiliteSponsoring();
  const societe = await entreprise({ creeParId: porteur.id, porteurId: porteur.id });
  return { porteur, societe };
}

const saisie = (entrepriseId: string, relanceLe?: string) => ({
  entrepriseId,
  date: dans(-1),
  type: "APPEL",
  resume: "Échange fictif.",
  prochaineAction: "Rappeler",
  relanceLe,
});

const notifications = () => db.notification.findMany({ orderBy: { createdAt: "asc" } });

async function ajouter(entrepriseId: string, relanceLe?: string) {
  const resultat = await actions.ajouterEchangeSponsor(saisie(entrepriseId, relanceLe));
  if (!resultat.ok) throw new Error(JSON.stringify(resultat.erreurs));
  return resultat.id;
}

describe("accès", () => {
  it("refuse toute action et toute lecture sans habilitation, sans aucune donnée", async () => {
    const { porteur, societe } = await preparer();
    const { id } = await echange({
      entrepriseId: societe.id,
      auteurId: porteur.id,
      relanceLe: dans(1),
    });
    const appels = () => [
      actions.listerEchangesSponsor({ entrepriseId: societe.id }),
      actions.ajouterEchangeSponsor(saisie(societe.id)),
      actions.modifierEchangeSponsor({ id, resume: "Autre" }),
      actions.marquerRelanceFaite(id),
      actions.creerActiviteEchange({ echangeId: id, titre: "Activité fictive" }),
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
    expect(await db.echangeSponsor.count()).toBe(1);
    expect(await db.activite.count()).toBe(0);
  });

  it("laisse un habilité lire le journal", async () => {
    const { porteur, societe } = await preparer();
    await seConnecter(porteur);
    await ajouter(societe.id, dans(0));
    await expect(
      actions.listerEchangesSponsor({ entrepriseId: societe.id }),
    ).resolves.toMatchObject({
      ok: true,
      total: 1,
      echanges: [{ resume: "Échange fictif.", relanceDue: true, relanceFaite: false }],
    });
    await expect(
      actions.ajouterEchangeSponsor({ ...saisie(societe.id), date: dans(1) }),
    ).resolves.toMatchObject({ ok: false, erreurs: { date: expect.any(Array) } });
  });
});

describe("relances", () => {
  it("prévient le porteur à la saisie d'une relance due, une seule fois, sans nom", async () => {
    const { porteur, societe } = await preparer();
    await seConnecter(porteur);
    const id = await ajouter(societe.id, dans(0));
    await actions.modifierEchangeSponsor({ id, resume: "Résumé corrigé." });
    expect(await emettreRelances()).toBe(0);
    const recues = await notifications();
    expect(recues).toMatchObject([
      {
        compteId: porteur.id,
        type: "RELANCE_SPONSOR",
        cle: `RELANCE_SPONSOR:${id}:${dans(0)}`,
      },
    ]);
    // Ni nom d'entreprise ni montant : la date est le seul nombre du texte.
    expect(recues[0].texte).not.toContain(societe.raisonSociale);
    expect(recues[0].texte).toBe(
      `Une relance de sponsoring est à faire depuis le ${formaterJour(dans(0))}.`,
    );
  });

  it("attend la date, puis n'annonce qu'une fois, même après lecture", async () => {
    const { porteur, societe } = await preparer();
    await seConnecter(porteur);
    await ajouter(societe.id, dans(3));
    expect(await notifications()).toHaveLength(0);
    const jour = new Date(`${dans(3)}T08:00:00Z`);
    const bilans = await Promise.all([emettreRelances(jour), emettreRelances(jour)]);
    expect(bilans.sort()).toEqual([0, 1]);
    await db.notification.updateMany({ data: { lueLe: new Date() } });
    expect(await emettreRelances(jour)).toBe(0);
  });

  it("se clôt, se reporte et s'annonce de nouveau", async () => {
    const { porteur, societe } = await preparer();
    await seConnecter(porteur);
    const id = await ajouter(societe.id, dans(-2));
    await actions.modifierEchangeSponsor({ id, relanceLe: dans(-1) });
    expect((await notifications()).map((n) => n.lueLe !== null)).toEqual([true, false]);
    await expect(actions.marquerRelanceFaite(id)).resolves.toMatchObject({ ok: true });
    await expect(actions.marquerRelanceFaite(id)).resolves.toMatchObject({ ok: false });
    expect((await notifications()).every((n) => n.lueLe !== null)).toBe(true);
    expect(await emettreRelances()).toBe(0);
  });

  it("ne prévient pas un porteur sans accès, désactivé ou absent", async () => {
    const admin = await administrateur();
    const porteurs = [await sansCommission(), await habiliteSponsoring({ actif: false }), null];
    for (const porteur of porteurs) {
      const societe = await entreprise({ creeParId: admin.id, porteurId: porteur?.id });
      await echange({ entrepriseId: societe.id, auteurId: admin.id, relanceLe: dans(-1) });
    }
    expect(await emettreRelances()).toBe(0);
    expect(await notifications()).toHaveLength(0);
  });

  it("protège la route par CRON_SECRET et ne renvoie que des nombres", async () => {
    const { porteur, societe } = await preparer();
    await echange({ entrepriseId: societe.id, auteurId: porteur.id, relanceLe: dans(-1) });
    const secret = randomBytes(32).toString("hex");
    const appeler = (jeton?: string) =>
      POST(
        new Request("http://localhost/api/sponsors/rappels", {
          method: "POST",
          headers: jeton ? { authorization: `Bearer ${jeton}` } : {},
        }),
      );
    expect((await appeler(secret)).status).toBe(401);
    vi.stubEnv("CRON_SECRET", secret);
    await seConnecter(porteur);
    expect((await appeler()).status).toBe(401);
    expect((await appeler(`${secret}x`)).status).toBe(401);
    expect(await notifications()).toHaveLength(0);
    const reponse = await appeler(secret);
    expect(reponse.status).toBe(200);
    expect(await reponse.json()).toEqual({ ok: true, notifications: 1 });
  });
});

describe("activité liée", () => {
  const demande = (echangeId: string) => ({ echangeId, titre: "Préparer un dossier" });

  it("suit les droits du module projet", async () => {
    const { porteur, societe } = await preparer();
    const { id } = await echange({ entrepriseId: societe.id, auteurId: porteur.id });
    // Habilité, mais pas responsable de la commission.
    await seConnecter(porteur);
    await expect(actions.creerActiviteEchange(demande(id))).resolves.toMatchObject({ ok: false });
    expect(await db.activite.count()).toBe(0);
    await seConnecter(await administrateur());
    const resultat = await actions.creerActiviteEchange(demande(id));
    expect(resultat).toMatchObject({ ok: true, id });
    expect(await db.activite.findFirstOrThrow()).toMatchObject({
      titre: "Préparer un dossier",
      commission: "sponsoring-partenariats",
      description: null,
    });
    expect((await db.echangeSponsor.findUniqueOrThrow({ where: { id } })).activiteId).not.toBeNull();
    await expect(actions.creerActiviteEchange(demande(id))).resolves.toMatchObject({ ok: false });
    expect(await db.activite.count()).toBe(1);
  });

  it("est ouverte à un habilité responsable de la commission", async () => {
    const { societe } = await preparer();
    const compte = await habiliteSponsoring({
      appartenances: [{ commission: "sponsoring-partenariats", role: "RESPONSABLE" }],
    });
    const { id } = await echange({ entrepriseId: societe.id, auteurId: compte.id });
    await seConnecter(compte);
    await expect(actions.creerActiviteEchange(demande(id))).resolves.toMatchObject({ ok: true });
  });
});
