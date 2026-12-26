import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  commandesAccueil,
  commandesFiche,
  compteurs,
  dateParlante,
  decrireCible,
  decrireErreur,
  etatCanaux,
  lienDestinataires,
  lienEnvois,
  lireFiltresDestinataires,
  lireFiltresEnvois,
  nomCanal,
  nomCible,
  progression,
  typesVisibles,
} from "@/components/admin/communication/envois/affichage";
import {
  soumettreAnnulation,
  soumettreReprise,
} from "@/components/admin/communication/envois/actions";
import type { Profil } from "@/server/communication/droits";
import { cibleAudienceSchema } from "@/server/communication/validation/audiences";

const moteur = vi.hoisted(() => ({
  annuler: vi.fn(async () => ({ ok: true })),
  reprendre: vi.fn(async () => ({ ok: true, repris: 2 })),
}));
vi.mock("@/server/communication/actions/envois", () => ({
  annulerCampagne: moteur.annuler,
  reprendreEchecsCampagne: moteur.reprendre,
}));
vi.mock("@/components/admin/conclure", () => ({
  conclure: vi.fn(async () => ({})),
}));

const profil = (surcharges: Partial<Profil> = {}): Profil => ({
  id: "compte-fictif",
  nom: "Compte Fictif",
  role: "MEMBRE",
  actif: true,
  tresorerie: false,
  communication: false,
  appartenances: [],
  ...surcharges,
});

const administrateur = profil({ role: "ADMINISTRATEUR" });
const habilite = profil({ communication: true });
const responsable = profil({
  appartenances: [{ commission: "transport", role: "RESPONSABLE" }],
});
const membre = profil();

describe("droits affichés à l’accueil", () => {
  it.each([
    ["administrateur", administrateur, [true, true, true]],
    ["habilité", habilite, [true, true, false]],
    ["responsable", responsable, [true, false, false]],
    ["membre", membre, [false, false, false]],
  ])("%s", (_nom, compte, [nouveau, desinscriptions, reglages]) => {
    expect(commandesAccueil(compte)).toEqual({ nouveau, desinscriptions, reglages });
  });

  it("ne propose au filtre que les destinataires dont l’historique est visible", () => {
    expect(typesVisibles(administrateur)).toEqual(["INSCRITS", "CLUBS", "COMITE"]);
    expect(typesVisibles(habilite)).toEqual(["INSCRITS", "CLUBS", "COMITE"]);
    expect(typesVisibles(responsable)).toEqual(["COMITE"]);
    expect(typesVisibles(membre)).toEqual(["COMITE"]);
  });
});

const campagne = (surcharges: Partial<Parameters<typeof commandesFiche>[0]> = {}) => ({
  statut: "EN_COURS" as const,
  canal: "EMAIL" as const,
  modeWhatsApp: null,
  parStatut: { ENVOYE: 3, ECHEC: 4, ECARTE: 2, EN_ATTENTE: 1 },
  statistiques: { total: 10, issuesInconnues: 1 },
  droits: { gerer: true, exporter: true },
  ...surcharges,
});

describe("commandes de la fiche", () => {
  it("sépare les échecs sûrs des issues inconnues", () => {
    expect(commandesFiche(campagne())).toEqual({
      reprendreBrouillon: false,
      whatsapp: false,
      reprise: { sures: 3, inconnues: 1 },
      annuler: true,
      exporter: true,
    });
  });

  it("ne montre aucune commande sans droit de gestion ni d’export", () => {
    expect(
      commandesFiche(campagne({ droits: { gerer: false, exporter: false } })),
    ).toEqual({
      reprendreBrouillon: false,
      whatsapp: false,
      reprise: null,
      annuler: false,
      exporter: false,
    });
  });

  it("propose le brouillon à reprendre, l’envoi par lien en cours, rien après la fin", () => {
    const brouillon = campagne({
      statut: "BROUILLON",
      parStatut: {},
      statistiques: { total: 0, issuesInconnues: 0 },
    });
    expect(commandesFiche(brouillon)).toMatchObject({
      reprendreBrouillon: true,
      annuler: true,
      exporter: false,
      reprise: null,
    });
    const lien = { canal: "WHATSAPP" as const, modeWhatsApp: "LIEN" as const };
    expect(commandesFiche(campagne(lien)).whatsapp).toBe(true);
    expect(commandesFiche(campagne({ ...lien, statut: "PLANIFIEE" })).whatsapp).toBe(false);
    expect(commandesFiche(campagne({ ...lien, modeWhatsApp: "API" })).whatsapp).toBe(false);
    expect(commandesFiche(campagne({ statut: "TERMINEE" })).annuler).toBe(false);
    expect(commandesFiche(campagne({ statut: "ANNULEE" }))).toMatchObject({
      annuler: false,
      reprise: null,
    });
  });
});

describe("compteurs et progression", () => {
  it("compte envoyés, échecs et écartés d’un e-mail", () => {
    expect(
      compteurs(campagne({ parStatut: { ENVOYE: 3, ECARTE: 2 } })).map(
        ({ libelle, nombre }) => [libelle, nombre],
      ),
    ).toEqual([
      ["Envoyés", 3],
      ["Échecs", 0],
      ["Écartés", 2],
    ]);
  });

  it("compte à envoyer et marqués pour un envoi par lien", () => {
    const lien = campagne({
      canal: "WHATSAPP",
      modeWhatsApp: "LIEN",
      parStatut: { A_ENVOYER: 5, MARQUE_ENVOYE: 1, ECARTE: 2 },
    });
    expect(compteurs(lien).map(({ libelle }) => libelle)).toEqual([
      "À envoyer",
      "Marqués envoyés",
      "Écartés",
    ]);
    expect(progression(lien)).toMatchObject({ faits: 1, total: 6 });
    expect(progression(lien)?.phrase).toMatch(/marqué envoyé sur 6$/);
  });

  it("n’affiche rien tant qu’aucune ligne n’existe ; les écartés ne comptent pas", () => {
    expect(compteurs(campagne({ parStatut: {} }))).toEqual([]);
    expect(progression(campagne({ parStatut: { ECARTE: 3 } }))).toBeNull();
    expect(progression(campagne())).toMatchObject({ faits: 3, total: 8 });
  });

  it("date selon l’état", () => {
    const dates = {
      createdAt: new Date("2027-03-01T10:00:00Z"),
      planifieeLe: new Date("2027-03-03T14:05:00Z"),
      lanceeLe: null,
      termineeLe: null,
      annuleeLe: null,
    };
    expect(dateParlante({ ...dates, statut: "PLANIFIEE" })).toMatch(/^Prévu le 3\s+mars 2027/);
    expect(dateParlante({ ...dates, statut: "BROUILLON" })).toMatch(/^Créé le 1er\s+mars/);
  });
});

describe("cible et filtres en toutes lettres", () => {
  const lire = (cible: unknown) =>
    Object.fromEntries(
      decrireCible(cibleAudienceSchema.parse(cible)).map(({ terme, valeur }) => [terme, valeur]),
    );

  it("dit la règle des annulés quand aucun statut n’est demandé", () => {
    expect(lire({ type: "INSCRITS" })).toEqual({
      Destinataires: "Inscrits : participants et payeurs",
      "Statut de l’inscription": "Tous, sauf les annulés",
    });
    expect(lire({ type: "CLUBS", statuts: ["PAYE"] })).toEqual({
      Destinataires: "Clubs inscrits",
      "Statut de la cotisation": "Payé",
    });
  });

  it("ne dit que les filtres posés, avec leurs libellés", () => {
    const lu = lire({
      type: "INSCRITS",
      destinataires: "PAYEURS",
      formules: ["PACK_GALA"],
      qualites: ["ROTARIEN", "CONJOINT"],
      club: "Club Fictif",
      besoinNavette: false,
    });
    expect(lu.Destinataires).toBe("Inscrits : payeurs seulement");
    expect(lu["Qualité"]).toBe("Rotarien, Conjoint");
    expect(lu.Club).toBe("nom contenant «\u00A0Club Fictif\u00A0»");
    expect(lu["Besoin d’une navette"]).toBe("Non");
    expect(lu).not.toHaveProperty("Hébergement");
  });

  it("nomme les sélections du comité", () => {
    expect(lire({ type: "COMITE", selection: "TOUS" }).Destinataires).toBe("Tout le comité");
    expect(
      lire({ type: "COMITE", selection: "COMMISSION", commission: "transport" }).Destinataires,
    ).toBe("Membres de la commission Transport");
    expect(nomCible({ typeCible: "COMITE", commission: "transport" })).toBe(
      "Commission Transport",
    );
    expect(nomCanal({ canal: "WHATSAPP", modeWhatsApp: "LIEN" })).toBe(
      "WhatsApp, par lien, depuis votre WhatsApp",
    );
  });
});

describe("filtres de l’adresse", () => {
  it("n’accepte que des valeurs fermées et visibles", () => {
    expect(
      lireFiltresEnvois({ statut: "TERMINEE", canal: "", type: "INSCRITS", q: "Nom" }, ["COMITE"]),
    ).toEqual({ statut: "TERMINEE", canal: undefined, typeCible: undefined });
    expect(lienEnvois({ statut: "EN_COURS", typeCible: "CLUBS" }, 2)).toBe(
      "/admin/communication?statut=EN_COURS&type=CLUBS&page=2",
    );
    expect(lienEnvois({})).toBe("/admin/communication");
  });

  it("ne garde un motif qu’avec les écartés", () => {
    expect(lireFiltresDestinataires({ statut: "ENVOYE", motif: "DOUBLON" })).toEqual({
      statut: "ENVOYE",
      motif: undefined,
    });
    expect(lireFiltresDestinataires({ motif: "DOUBLON", statut: "x@example.test" })).toEqual({
      statut: undefined,
      motif: "DOUBLON",
    });
    expect(lienDestinataires("abc", { statut: "ECARTE", motif: "DOUBLON" })).toBe(
      "/admin/communication/abc?statut=ECARTE&motif=DOUBLON#destinataires",
    );
  });
});

describe("état des canaux et erreurs", () => {
  const etat = (smtpConfigure: boolean, courrielPossible: boolean, auto = false) =>
    etatCanaux({ smtpConfigure, courrielPossible, whatsappAutomatique: auto });

  it("dit le vrai selon la configuration", () => {
    expect(etat(true, true)[0]).toMatchObject({ pret: true, texte: "Prêt à envoyer." });
    expect(etat(false, true)[0].texte).toMatch(/console/);
    expect(etat(false, false)[0].texte).toMatch(/restent en attente/);
    expect(etat(true, true)[1].texte).toMatch(/manuel par liens/);
    expect(etat(true, true, true)[1].texte).toMatch(/automatique actif/);
  });

  it("dit une issue inconnue en clair", () => {
    expect(decrireErreur("ISSUE_INCONNUE:ETIMEDOUT")).toMatch(/peut-être parti/);
    for (const code of ["550", "EAUTH", "PREPARATION"]) {
      expect(decrireErreur(code)).toBe("La dernière tentative d’envoi a échoué.");
    }
    expect(decrireErreur(null)).toBeNull();
  });
});

describe("actions de la fiche", () => {
  const formulaire = (champs: Record<string, string>) => {
    const donnees = new FormData();
    for (const [nom, valeur] of Object.entries(champs)) donnees.set(nom, valeur);
    return donnees;
  };
  beforeEach(() => vi.clearAllMocks());

  it("ne renvoie les issues inconnues que si la case est cochée", async () => {
    await soumettreReprise({}, formulaire({ campagneId: "abc" }));
    expect(moteur.reprendre).toHaveBeenLastCalledWith({
      campagneId: "abc",
      inclureIssuesInconnues: false,
    });
    await soumettreReprise({}, formulaire({ campagneId: "abc", inclureIssuesInconnues: "oui" }));
    expect(moteur.reprendre).toHaveBeenLastCalledWith({
      campagneId: "abc",
      inclureIssuesInconnues: true,
    });
  });

  it("transmet le motif d’annulation", async () => {
    await soumettreAnnulation({}, formulaire({ campagneId: "abc", motif: "Doublon" }));
    expect(moteur.annuler).toHaveBeenCalledWith({ campagneId: "abc", motif: "Doublon" });
  });
});
