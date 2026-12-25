import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  FICHIERS,
  ROUTE_EXPORT,
  ROUTE_TELECHARGEMENT,
} from "@/components/admin/export/champs";
import {
  FormulairesExport,
  RappelConfidentialite,
} from "@/components/admin/export/FormulairesExport";
import {
  formatAnciennete,
  lignesFormules,
  phraseAnnules,
  sommeAVerifier,
} from "@/components/admin/tableauDeBord/calculs";
import PageTableauDeBord from "@/app/admin/(espace)/page";
import * as relais from "@/app/admin/(espace)/export/telecharger/route";
import { GET } from "@/app/api/admin/export/route";
import * as exports from "@/server/admin/export";
import { filtresClubsSchema, filtresDossiersSchema } from "@/server/admin/schemas";
import type { Compte, Statistiques } from "@/server/admin/statistiques";

const session = vi.hoisted(() => ({ ouverte: true }));
vi.mock("@/server/auth/garde", () => ({
  compteConnecte: async () =>
    session.ouverte ? { acteur: "compte-essai", role: "MEMBRE", nom: "Essai" } : null,
  requireAdmin: async () => ({ acteur: "compte-essai", role: "MEMBRE", nom: "Essai" }),
}));
vi.mock("@/components/admin/garde", () => ({
  exigerCompte: vi.fn(),
  exigerResultat: (resultat: unknown) => resultat,
}));
vi.mock("@/server/actions/admin", () => {
  const vide = async () => ({ ok: true, elements: [], total: 0, page: 1, parPage: 1, pages: 0 });
  return {
    listerDemandesPartenariat: vide,
    listerDossiers: vide,
    listerInscriptionsClub: vide,
    listerMessagesContact: vide,
    listerPaiementsAVerifier: vide,
    statistiques: async () => ({ ok: true }),
  };
});
// Composant serveur asynchrone : le rendu statique d’essai ne sait pas l’attendre.
vi.mock("@/components/admin/comptes/RappelMotDePasse", () => ({ RappelMotDePasse: () => null }));
vi.mock("@/components/admin/BandeauResultat", () => ({ BandeauResultat: () => null }));
vi.mock("@/server/journal", () => ({ journaliser: vi.fn() }));
vi.mock("@/server/admin/export", () => ({
  exporterParticipants: vi.fn(async () => ({ contenu: "", lignes: 0 })),
  exporterClubs: vi.fn(async () => ({ contenu: "", lignes: 0 })),
}));

const html = renderToStaticMarkup(createElement(FormulairesExport));
const formulaires = html.match(/<form[\s\S]*?<\/form>/g) ?? [];
const noms = (formulaire: string) =>
  [...formulaire.matchAll(/<(?:input|select)\b[^>]*?\sname="([^"]+)"/g)].map((m) => String(m[1]));
const appeler = (parametres: Record<string, string>) =>
  GET(new Request(`http://essai.local${ROUTE_EXPORT}?${new URLSearchParams(parametres)}`));

beforeEach(() => {
  vi.clearAllMocks();
  session.ouverte = true;
});

const poster = (champs: Record<string, string>, entetes: Record<string, string> = {}) =>
  relais.POST(
    new Request(`http://essai.local${ROUTE_TELECHARGEMENT}`, {
      method: "POST",
      headers: entetes,
      body: new URLSearchParams(champs),
    }),
  );

describe("relais du téléchargement", () => {
  it("n’accepte que la méthode POST", () => {
    expect(Object.keys(relais)).toEqual(["POST"]);
  });

  it("rend le fichier du moteur et lui transmet le club", async () => {
    const reponse = await poster({ type: "participants", club: "Essai" });
    expect(reponse.status).toBe(200);
    expect(reponse.headers.get("Content-Type")).toContain("text/csv");
    expect(reponse.headers.get("Content-Disposition")).toContain("daloa2028-participants-");
    expect(reponse.headers.get("Cache-Control")).toBe("no-store");
    expect(vi.mocked(exports.exporterParticipants).mock.lastCall?.[0]).toMatchObject({
      club: "Essai",
    });
  });

  it("renvoie à la connexion sans session, sans rien lire", async () => {
    session.ouverte = false;
    const reponse = await poster({ type: "clubs" });
    expect(reponse.status).toBe(303);
    expect(reponse.headers.get("Location")).toBe("/admin/connexion?motif=expiree");
    expect(exports.exporterClubs).not.toHaveBeenCalled();
  });

  it("revient à la page d’export sans recopier la saisie", async () => {
    const reponse = await poster({ type: "clubs", club: "x".repeat(101) });
    expect(reponse.status).toBe(303);
    expect(reponse.headers.get("Location")).toBe("/admin/export?erreur=filtres");
  });

  it.each<Record<string, string>>([
    { "sec-fetch-site": "cross-site" },
    { "sec-fetch-site": "same-site" },
    { origin: "http://ailleurs.local", host: "essai.local" },
  ])("refuse une demande venue d’ailleurs : %o", async (entetes) => {
    expect((await poster({ type: "clubs" }, entetes)).status).toBe(403);
    expect(exports.exporterClubs).not.toHaveBeenCalled();
  });
});

describe("formulaires d’export", () => {
  it("envoie deux formulaires natifs en POST vers le relais", () => {
    expect(formulaires).toHaveLength(2);
    for (const formulaire of formulaires) {
      expect(formulaire).toContain('method="post"');
      expect(formulaire).toContain(`action="${ROUTE_TELECHARGEMENT}"`);
      expect(formulaire).toContain('type="submit"');
    }
  });

  it("ne nomme que des paramètres acceptés par la route, sans recherche libre", () => {
    expect(noms(formulaires[0] ?? "")).toEqual(["type", "statut", "formule", "typeDossier", "club"]);
    expect(noms(formulaires[1] ?? "")).toEqual(["type", "statut", "club"]);
    const schemas = [filtresDossiersSchema, filtresClubsSchema];
    schemas.forEach((schema, rang) => {
      for (const nom of noms(formulaires[rang] ?? "").filter((n) => n !== "type")) {
        expect(Object.keys(schema.shape)).toContain(nom);
      }
    });
    expect(html).not.toContain('name="recherche"');
  });

  it.each(FICHIERS)("$type : envoyé sans filtre, il est accepté", async ({ type, choix }) => {
    const vides = Object.fromEntries([...choix.map((c) => c.nom), "club"].map((n) => [n, ""]));
    const reponse = await appeler({ type, ...vides });
    expect(reponse.status).toBe(200);
    expect(reponse.headers.get("Content-Disposition")).toContain(`daloa2028-${type}-`);
  });

  it.each(FICHIERS)("$type : chaque option est transmise au moteur", async ({ type, choix }) => {
    const exporter =
      type === "participants" ? exports.exporterParticipants : exports.exporterClubs;
    for (const { nom, options } of choix) {
      for (const { valeur } of options) {
        expect((await appeler({ type, [nom]: valeur, club: "Essai" })).status).toBe(200);
        expect(vi.mocked(exporter).mock.lastCall?.[0]).toMatchObject({
          [nom]: valeur,
          club: "Essai",
        });
      }
    }
  });

  it("rappelle la confidentialité", () => {
    const rappel = renderToStaticMarkup(createElement(RappelConfidentialite));
    for (const mot of ["restrictions alimentaires", "lieu sûr", "Supprimez", "journal"]) {
      expect(rappel).toContain(mot);
    }
  });
});

const compte = (attente: number, verif: number, payes: number, annules: number): Compte => ({
  total: attente + verif + payes,
  parStatut: {
    EN_ATTENTE_PAIEMENT: attente,
    PAIEMENT_A_VERIFIER: verif,
    PAYE: payes,
    ANNULE: annules,
  },
});

const participants = (annules: number): Statistiques["participants"] => ({
  ...compte(1, 2, 3, annules),
  parFormule: {
    PACK_GALA: compte(1, 0, 3, annules),
    PACK_DEJEUNERS: compte(0, 2, 0, 0),
    SIMPLE: compte(0, 0, 0, 0),
    ROTARACT: compte(0, 0, 0, 0),
  },
});

describe("calculs du tableau de bord", () => {
  const maintenant = new Date("2027-03-10T12:00:00Z");

  it.each([
    ["2027-03-10T11:30:00Z", "depuis moins d’une heure"],
    ["2027-03-10T11:00:00Z", "depuis 1\u00A0heure"],
    ["2027-03-09T13:00:00Z", "depuis 23\u00A0heures"],
    ["2027-03-09T12:00:00Z", "depuis 1\u00A0jour"],
    ["2027-02-26T12:00:00Z", "depuis 12\u00A0jours"],
    ["2027-03-10T12:05:00Z", "depuis moins d’une heure"],
  ])("date l’attente depuis %s", (depuis, attendu) => {
    expect(formatAnciennete(new Date(depuis), maintenant)).toBe(attendu);
  });

  it("additionne le montant annoncé, à défaut le montant demandé", () => {
    expect(
      sommeAVerifier([
        { montantFcfa: 70_000, montantRecuFcfa: null },
        { montantFcfa: 40_000, montantRecuFcfa: 25_000 },
        { montantFcfa: 25_000, montantRecuFcfa: 0 },
      ]),
    ).toBe(95_000);
    expect(sommeAVerifier([])).toBe(0);
  });

  it("range les formules dans l’ordre des tarifs", () => {
    expect(lignesFormules(participants(0)).map((l) => l.code)).toEqual([
      "PACK_GALA",
      "PACK_DEJEUNERS",
      "SIMPLE",
      "ROTARACT",
    ]);
  });

  it("ne mentionne les annulés que s’il y en a", () => {
    expect(phraseAnnules(participants(0))).toBeNull();
    expect(phraseAnnules(participants(2))).toBe(
      "Dossiers annulés, non comptés ci-dessus. Pack complet : 2.",
    );
  });
});

describe("tableau de bord d’une base vide", () => {
  it("le dit et indique la suite, sans tableau ni montant", async () => {
    const page = renderToStaticMarkup(
      await PageTableauDeBord({ searchParams: Promise.resolve({}) }),
    );
    expect(page.match(/<h1/g)).toHaveLength(1);
    expect(page).toContain("Aucune inscription pour l’instant");
    expect(page).toContain('href="/inscription"');
    expect(page).toContain("Aucun message reçu pour l’instant.");
    expect(page).not.toContain("<table");
    expect(page).not.toContain("FCFA");
  });
});
