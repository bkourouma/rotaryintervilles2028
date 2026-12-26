// Import et export CSV des entreprises.
import {
  contactSponsor,
  entreprise,
  habiliteSponsoring,
  seConnecter,
  viderSponsors,
} from "./helpers";

import { beforeEach, expect, it, vi } from "vitest";

import { GET, HEAD } from "@/app/api/sponsors/export/route";
import { db } from "@/server/db";
import { importerEntreprises } from "@/server/sponsors/actions/import";
import { LONGUEUR_MAX_IMPORT, MAX_LIGNES_IMPORT } from "@/server/sponsors/validation/entreprises";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

let auteurId = "";

beforeEach(async () => {
  await viderSponsors();
  const compte = await habiliteSponsoring();
  auteurId = compte.id;
  await seConnecter(compte);
});

const ENTETE =
  "Raison sociale;Nom public;Secteur;Site web;Adresse;Origine;Notes;Contact : nom;Contact : prénoms;Contact : fonction;Contact : e-mail;Contact : téléphone";

it("importe entreprises et contacts, signale les doublons sans les recréer", async () => {
  await entreprise({ creeParId: auteurId, raisonSociale: "Déjà Là Fictive" });
  const contenu = [
    `\uFEFF${ENTETE}`,
    'Nouvelle Fictive;;Secteur fictif;https://exemple.example.test;"Rue fictive ; porte 1";Recommandation;;Contact Fictif;;;c@example.test;07 00 00 00 02',
    "DEJA LA fictive;;Autre secteur",
    "Seule Fictive",
    "nouvelle fictive",
  ].join("\r\n");

  await expect(importerEntreprises({ contenu })).resolves.toEqual({
    ok: true,
    creees: 2,
    contactsCrees: 1,
    doublons: [
      { ligne: 3, raisonSociale: "DEJA LA fictive", motif: "Déjà enregistrée." },
      { ligne: 5, raisonSociale: "nouvelle fictive", motif: "Même nom qu’à la ligne 2." },
    ],
  });
  const creee = await db.entreprise.findUniqueOrThrow({
    where: { cle: "nouvelle fictive" },
    include: { contacts: true, changements: true },
  });
  expect(creee).toMatchObject({
    adresse: "Rue fictive ; porte 1",
    origine: "RECOMMANDATION",
    etape: "IDENTIFIE",
    creeParId: auteurId,
    contacts: [{ nom: "Contact Fictif", telephone: "+2250700000002", principal: true }],
    changements: [{ apres: "IDENTIFIE", avant: null }],
  });
  const existante = await db.entreprise.findUniqueOrThrow({ where: { cle: "deja la fictive" } });
  expect(existante.secteur).toBeNull();
  const [trace] = await db.journalAudit.findMany();
  expect(trace).toMatchObject({
    action: "ENTREPRISES_IMPORTEES",
    details: "2 entreprise(s) créée(s)\u00A0; 2 doublon(s)",
  });
});

it("ne crée rien à la moindre erreur et la rapporte ligne par ligne", async () => {
  const contenu = [
    ENTETE,
    "Valide Fictive",
    "Site Fictive;;;javascript:alert(1)",
    "X;;;;;Inconnue",
    "Contact Fictive;;;;;;;;;;pas-une-adresse",
    'Guillemet Fictive;"ouvert',
  ].join("\n");

  const r = await importerEntreprises({ contenu });
  expect(r.ok).toBe(false);
  if (r.ok) return;
  expect(Object.keys(r.erreurs)).toEqual(["ligne.3", "ligne.4", "ligne.5", "ligne.6"]);
  expect(r.erreurs["ligne.3"]).toEqual([expect.stringMatching(/^Site web\u00A0: /)]);
  expect(r.erreurs["ligne.4"]).toHaveLength(2);
  expect(r.erreurs["ligne.5"]).toEqual([
    expect.stringMatching(/^Contact : e-mail\u00A0: /),
    "Contact\u00A0: indiquez son nom.",
  ]);
  expect(await db.entreprise.count()).toBe(0);
  expect(await db.journalAudit.count()).toBe(0);
});

it("borne la taille et le nombre de lignes", async () => {
  await expect(importerEntreprises({ contenu: "a".repeat(LONGUEUR_MAX_IMPORT + 1) })).resolves.toEqual({
    ok: false,
    erreurs: { contenu: ["Le fichier est trop volumineux."] },
  });
  const trop = Array.from({ length: MAX_LIGNES_IMPORT + 1 }, (_, i) => `Fictive ${i}`).join("\n");
  await expect(importerEntreprises({ contenu: trop })).resolves.toMatchObject({
    ok: false,
    erreurs: { contenu: [expect.stringContaining("dépasse")] },
  });
  await expect(importerEntreprises({ contenu: ENTETE })).resolves.toMatchObject({ ok: false });
  expect(await db.entreprise.count()).toBe(0);
});

it("importe le maximum de lignes admis", async () => {
  const contenu = Array.from({ length: MAX_LIGNES_IMPORT }, (_, i) => `Fictive ${i}`).join("\n");
  await expect(importerEntreprises({ contenu })).resolves.toMatchObject({
    ok: true,
    creees: MAX_LIGNES_IMPORT,
  });
});

const exporter = (requete = "") => GET(new Request(`http://localhost/api/sponsors/export${requete}`));

it("exporte avec BOM, cellules neutralisées, filtres et trace", async () => {
  const { id } = await entreprise({
    creeParId: auteurId,
    raisonSociale: "=FORMULE Fictive",
    notes: "+note fictive",
    etape: "CONFIRME",
  });
  await contactSponsor({ entrepriseId: id, telephone: "+2250700000003", principal: true });
  await entreprise({ creeParId: auteurId, raisonSociale: "Écartée Fictive" });

  const reponse = await exporter("?etape=CONFIRME");
  expect(reponse.status).toBe(200);
  expect(reponse.headers.get("cache-control")).toBe("private, no-store");
  expect(reponse.headers.get("content-disposition")).toContain("attachment");
  const octets = new Uint8Array(await reponse.arrayBuffer());
  expect([...octets.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  const texte = new TextDecoder().decode(octets);
  expect(texte).toContain(`"'=FORMULE Fictive"`);
  expect(texte).toContain(`"'+note fictive"`);
  expect(texte).toContain("(+225) 07 00 00 00 03");
  expect(texte).not.toContain("Écartée");
  expect(await db.journalAudit.findMany()).toMatchObject([
    { acteur: auteurId, action: "EXPORT_CSV", cible: "sponsors", details: "1 ligne(s)" },
  ]);
});

it("refuse HEAD, sans export ni trace", async () => {
  const reponse = HEAD();
  expect(reponse.status).toBe(405);
  expect(reponse.headers.get("allow")).toBe("GET");
  expect(await reponse.text()).toBe("");
  expect(await db.journalAudit.count()).toBe(0);
});

it("refuse un filtre d'export invalide", async () => {
  expect((await exporter("?etape=AUTRE_CHOSE")).status).toBe(400);
  expect(await db.journalAudit.count()).toBe(0);
});
