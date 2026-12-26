// Conversion d'une demande du formulaire public, sans doublon.
import {
  contactSponsor,
  demandePartenariat,
  entreprise,
  habiliteSponsoring,
  seConnecter,
  viderSponsors,
} from "./helpers";

import { beforeEach, expect, it, vi } from "vitest";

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

const attente = async () => {
  const r = await actions.listerDemandesNonConverties();
  if (!r.ok) throw new Error(JSON.stringify(r.erreurs));
  return r.elements;
};

it("crée l'entreprise et le contact, garde le lien, une seule fois", async () => {
  const demande = await demandePartenariat({ fonction: "Fonction fictive" });
  expect(await attente()).toMatchObject([{ id: demande.id, entrepriseExistante: null }]);

  const r = await actions.convertirDemandePartenariat({ demandeId: demande.id });
  if (!r.ok) throw new Error(JSON.stringify(r.erreurs));
  expect(r.entrepriseCreee).toBe(true);
  const fiche = await actions.lireEntreprise(r.entrepriseId);
  expect(fiche.ok && fiche.entreprise).toMatchObject({
    raisonSociale: demande.organisation,
    origine: "DEMANDE_RECUE",
    etape: "IDENTIFIE",
    contacts: [{ id: r.contactId, email: demande.email, principal: true }],
    historique: [{ apres: "IDENTIFIE" }],
    demandes: [{ demandeId: demande.id, message: "Message fictif." }],
  });
  expect(await attente()).toEqual([]);

  await expect(actions.convertirDemandePartenariat({ demandeId: demande.id })).resolves.toEqual({
    ok: false,
    erreurs: { demandeId: ["Cette demande a déjà été convertie."] },
  });
  expect(await db.entreprise.count()).toBe(1);
  expect(await db.contactSponsor.count()).toBe(1);
});

it("refuse un nom existant, sauf rattachement désigné sans doubler le contact", async () => {
  const existante = await entreprise({ creeParId: auteurId, raisonSociale: "Société Fictive Alpha" });
  await contactSponsor({
    entrepriseId: existante.id,
    email: "connu@example.test",
    principal: true,
  });
  const connue = await demandePartenariat({
    organisation: "société FICTIVE alpha",
    email: "connu@example.test",
  });
  const nouvelle = await demandePartenariat({
    organisation: "Autre libellé fictif",
    email: "nouveau@example.test",
  });
  expect((await attente()).find((d) => d.id === connue.id)?.entrepriseExistante).toEqual({
    id: existante.id,
    raisonSociale: existante.raisonSociale,
  });

  await expect(
    actions.convertirDemandePartenariat({ demandeId: connue.id }),
  ).resolves.toMatchObject({ ok: false, erreurs: { entrepriseId: [expect.any(String)] } });
  expect(await db.conversionDemande.count()).toBe(0);

  for (const demandeId of [connue.id, nouvelle.id]) {
    await expect(
      actions.convertirDemandePartenariat({ demandeId, entrepriseId: existante.id }),
    ).resolves.toMatchObject({ ok: true, entrepriseCreee: false });
  }
  expect(await db.entreprise.count()).toBe(1);
  const contacts = await db.contactSponsor.findMany({ orderBy: { createdAt: "asc" } });
  expect(contacts.map((c) => [c.email, c.principal])).toEqual([
    ["connu@example.test", true],
    ["nouveau@example.test", false],
  ]);
});

it("refuse une demande, une entreprise ou un nom inexploitables", async () => {
  await expect(
    actions.convertirDemandePartenariat({ demandeId: "inconnue" }),
  ).resolves.toEqual({ ok: false, erreurs: { demandeId: ["Demande introuvable."] } });
  const sansNom = await demandePartenariat({ organisation: "--" });
  await expect(
    actions.convertirDemandePartenariat({ demandeId: sansNom.id }),
  ).resolves.toMatchObject({ ok: false, erreurs: { entrepriseId: [expect.any(String)] } });
  await expect(
    actions.convertirDemandePartenariat({ demandeId: sansNom.id, entrepriseId: "inconnue" }),
  ).resolves.toEqual({ ok: false, erreurs: { entrepriseId: ["Entreprise introuvable."] } });
});
