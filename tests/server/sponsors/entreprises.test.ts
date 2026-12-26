// Entreprises, contacts, étapes, recherche et filtres.
import {
  contactSponsor,
  echange,
  engagement,
  entreprise,
  habiliteSponsoring,
  sansCommission,
  seConnecter,
  viderSponsors,
} from "./helpers";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/server/db";
import * as actions from "@/server/sponsors/actions/entreprises";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

let auteurId = "";

beforeEach(async () => {
  await viderSponsors();
  const compte = await habiliteSponsoring();
  auteurId = compte.id;
  await seConnecter(compte);
});

async function creer(entree: Record<string, unknown> = {}): Promise<string> {
  const r = await actions.creerEntreprise({ raisonSociale: "Société Fictive Alpha", ...entree });
  if (!r.ok) throw new Error(JSON.stringify(r.erreurs));
  return r.id;
}

const fiche = async (id: string) => {
  const r = await actions.lireEntreprise(id);
  if (!r.ok) throw new Error(JSON.stringify(r.erreurs));
  return r.entreprise;
};

describe("entreprise", () => {
  it("se crée à l'étape IDENTIFIE, avec historique et trace sans nom", async () => {
    const id = await creer({ siteWeb: "https://exemple.example.test", porteurId: auteurId });
    const e = await fiche(id);
    expect(e).toMatchObject({ etape: "IDENTIFIE", origine: "DEMARCHAGE", aUnLogo: false });
    expect(e.porteur).toMatchObject({ id: auteurId, aAcces: true });
    expect(e.historique).toMatchObject([{ avant: null, apres: "IDENTIFIE" }]);
    expect(await db.journalAudit.findMany()).toMatchObject([
      { acteur: auteurId, action: "ENTREPRISE_CREEE", cible: id, details: null },
    ]);
  });

  it("refuse un doublon à la création et au renommage", async () => {
    await creer();
    const doublon = { ok: false, erreurs: { raisonSociale: [expect.stringContaining("existe déjà")] } };
    await expect(
      actions.creerEntreprise({ raisonSociale: "  SOCIETE fictive, alpha " }),
    ).resolves.toEqual(doublon);
    const autre = await creer({ raisonSociale: "Société Fictive Bêta" });
    await expect(
      actions.modifierEntreprise({ entrepriseId: autre, raisonSociale: "Société Fictive Alpha" }),
    ).resolves.toEqual(doublon);
  });

  it.each([
    "javascript:alert(1)",
    "JavaScript://exemple.example.test/%0Aalert(1)",
    "data:text/html,fictif",
    "ftp://exemple.example.test",
    "https://identifiant:secret@exemple.example.test",
    "exemple.example.test",
  ])("refuse le site web « %s »", async (siteWeb) => {
    await expect(
      actions.creerEntreprise({ raisonSociale: "Société Fictive", siteWeb }),
    ).resolves.toMatchObject({ ok: false, erreurs: { siteWeb: [expect.any(String)] } });
    const id = await creer();
    await expect(
      actions.modifierEntreprise({ entrepriseId: id, siteWeb }),
    ).resolves.toMatchObject({ ok: false, erreurs: { siteWeb: [expect.any(String)] } });
    expect((await fiche(id)).siteWeb).toBeNull();
  });

  it("modifie partiellement et efface un champ", async () => {
    const id = await creer({ secteur: "Secteur fictif", notes: "Note fictive" });
    await expect(actions.modifierEntreprise({ entrepriseId: id, secteur: "" })).resolves.toEqual({
      ok: true,
    });
    expect(await fiche(id)).toMatchObject({ secteur: null, notes: "Note fictive" });
    const [trace] = await db.journalAudit.findMany({ where: { action: "ENTREPRISE_MODIFIEE" } });
    expect(trace.details).toBe("secteur");
  });

  it("refuse un porteur sans accès ou désactivé", async () => {
    const simple = await sansCommission();
    const inactif = await habiliteSponsoring({ actif: false });
    for (const porteurId of [simple.id, inactif.id, "inconnu"]) {
      await expect(
        actions.creerEntreprise({ raisonSociale: "Société Fictive", porteurId }),
      ).resolves.toMatchObject({ ok: false, erreurs: { porteurId: [expect.any(String)] } });
    }
    const r = await actions.listerPorteursSponsoring();
    expect(r.ok && r.porteurs.map((p) => p.id)).toEqual([auteurId]);
  });

  it("répond « introuvable » pour une entreprise absente", async () => {
    await expect(actions.lireEntreprise("inconnue")).resolves.toEqual({
      ok: false,
      erreurs: { _global: ["Entreprise introuvable."] },
    });
  });
});

describe("étapes", () => {
  it.each(["REFUSE", "SANS_SUITE"])("exige un motif pour %s", async (etape) => {
    const entrepriseId = await creer();
    await expect(
      actions.changerEtapeEntreprise({ entrepriseId, etape, motif: "  " }),
    ).resolves.toEqual({ ok: false, erreurs: { motif: ["Indiquez le motif."] } });
    await expect(
      actions.changerEtapeEntreprise({ entrepriseId, etape, motif: "Motif fictif" }),
    ).resolves.toEqual({ ok: true });
    expect((await fiche(entrepriseId)).historique[0]).toMatchObject({
      avant: "IDENTIFIE",
      apres: etape,
      motif: "Motif fictif",
      auteur: "Habilité Fictif",
    });
    const traces = await db.journalAudit.findMany({ where: { action: "ENTREPRISE_ETAPE" } });
    expect(traces.map((t) => t.details)).toEqual([`IDENTIFIE → ${etape}`]);
  });

  it("admet toute transition et ignore la même étape", async () => {
    const entrepriseId = await creer();
    for (const etape of ["CONFIRME", "CONFIRME", "CONTACTE"]) {
      await expect(actions.changerEtapeEntreprise({ entrepriseId, etape })).resolves.toEqual({
        ok: true,
      });
    }
    const e = await fiche(entrepriseId);
    expect(e.historique.map((h) => h.apres).sort()).toEqual(["CONFIRME", "CONTACTE", "IDENTIFIE"]);
    expect(e.etape).toBe("CONTACTE");
  });
});

describe("contacts", () => {
  it("normalise, garde un seul principal et se supprime", async () => {
    const entrepriseId = await creer();
    const premier = await actions.ajouterContactSponsor({
      entrepriseId,
      nom: "Premier Fictif",
      email: " Premier@Example.TEST ",
      telephone: "07 00 00 00 01",
      principal: true,
    });
    const second = await actions.ajouterContactSponsor({ entrepriseId, nom: "Second Fictif" });
    if (!premier.ok || !second.ok) throw new Error("Contacts non créés.");
    await expect(
      actions.modifierContactSponsor({ contactId: second.id, principal: true }),
    ).resolves.toEqual({ ok: true });
    let { contacts } = await fiche(entrepriseId);
    expect(contacts.map((c) => [c.nom, c.principal])).toEqual([
      ["Second Fictif", true],
      ["Premier Fictif", false],
    ]);
    expect(contacts[1]).toMatchObject({
      email: "premier@example.test",
      telephone: "+2250700000001",
    });
    await actions.modifierContactSponsor({ contactId: premier.id, fonction: "Fictive" });
    await expect(actions.supprimerContactSponsor(second.id)).resolves.toEqual({ ok: true });
    ({ contacts } = await fiche(entrepriseId));
    expect(contacts).toMatchObject([{ nom: "Premier Fictif", fonction: "Fictive" }]);
  });

  it("nomme le contact ou l'entreprise introuvable", async () => {
    await expect(actions.supprimerContactSponsor("inconnu")).resolves.toEqual({
      ok: false,
      erreurs: { contactId: ["Contact introuvable."] },
    });
    await expect(
      actions.ajouterContactSponsor({ entrepriseId: "inconnue", nom: "Contact Fictif" }),
    ).resolves.toEqual({ ok: false, erreurs: { entrepriseId: ["Entreprise introuvable."] } });
  });
});

describe("recherche et filtres", () => {
  const noms = async (filtres: Record<string, unknown>) => {
    const r = await actions.listerEntreprises(filtres);
    if (!r.ok) throw new Error(JSON.stringify(r.erreurs));
    return r.elements.map((e) => e.raisonSociale);
  };

  it("filtre par étape, format, porteur, secteur, relance due et texte, paginé", async () => {
    const creeParId = auteurId;
    const alpha = await entreprise({
      creeParId,
      raisonSociale: "Alpha Fictive",
      etape: "CONFIRME",
      porteurId: auteurId,
      secteur: "Énergie fictive",
    });
    const beta = await entreprise({ creeParId, raisonSociale: "Bêta Fictive" });
    const gamma = await entreprise({ creeParId, raisonSociale: "Gamma Fictive" });
    await engagement({ entrepriseId: alpha.id, format: "STAND_VILLAGE" });
    await contactSponsor({ entrepriseId: beta.id, nom: "Zoé-Contact", telephone: "+2250700000009" });
    const relance = { auteurId, type: "APPEL" as const };
    await echange({ ...relance, entrepriseId: beta.id, relanceLe: "2020-01-01" });
    // Faite ou future : pas due.
    await echange({
      ...relance,
      entrepriseId: alpha.id,
      relanceLe: "2020-01-01",
      relanceFaiteLe: new Date(),
    });
    await echange({ ...relance, entrepriseId: gamma.id, relanceLe: "2040-01-01" });

    expect(await noms({})).toEqual(["Alpha Fictive", "Bêta Fictive", "Gamma Fictive"]);
    expect(await noms({ etape: "CONFIRME" })).toEqual(["Alpha Fictive"]);
    expect(await noms({ format: "STAND_VILLAGE" })).toEqual(["Alpha Fictive"]);
    expect(await noms({ porteurId: auteurId })).toEqual(["Alpha Fictive"]);
    expect(await noms({ secteur: "energie FICTIVE" })).toEqual(["Alpha Fictive"]);
    expect(await noms({ relanceDue: "true" })).toEqual(["Bêta Fictive"]);
    expect(await noms({ recherche: "beta" })).toEqual(["Bêta Fictive"]);
    expect(await noms({ recherche: "zoe-contact" })).toEqual(["Bêta Fictive"]);
    expect(await noms({ recherche: "07 00 00 00 09" })).toEqual(["Bêta Fictive"]);
    expect(await noms({ recherche: "introuvable" })).toEqual([]);
    const page = await actions.listerEntreprises({ page: 2, parPage: 2 });
    expect(page).toMatchObject({ ok: true, total: 3, pages: 2 });
    expect(page.ok && page.elements.map((e) => e.raisonSociale)).toEqual(["Gamma Fictive"]);
  });

  it("résume le porteur, le format, le contact principal et la relance", async () => {
    const e = await entreprise({ creeParId: auteurId, porteurId: auteurId });
    await contactSponsor({ entrepriseId: e.id, principal: true });
    await db.compteComite.update({ where: { id: auteurId }, data: { sponsoring: false } });
    await seConnecter(await habiliteSponsoring());
    const r = await actions.listerEntreprises();
    expect(r.ok && r.elements[0]).toMatchObject({
      porteur: { id: auteurId, aAcces: false },
      format: null,
      contactPrincipal: { nom: "Contact" },
      relanceDue: false,
    });
  });

  it("refuse un filtre invalide", async () => {
    await expect(actions.listerEntreprises({ etape: "AUTRE_CHOSE" })).resolves.toMatchObject({
      ok: false,
      erreurs: { etape: [expect.any(String)] },
    });
  });
});
