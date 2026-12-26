import {
  administrateur,
  habilite,
  membre,
  profil as profilProjet,
  profilDe,
  responsable,
  viderCommunication,
} from "./helpers";

import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@/server/db";
import {
  STATUTS_CAMPAGNE,
  TYPES_CIBLE,
  type StatutCampagne,
  type TypeCible,
} from "@/server/communication/constantes";
import {
  cibleDroits,
  filtreCampagnesVisibles,
  peutDesabonnerContact,
  peutEcrire,
  peutExporterCampagne,
  peutGererCampagne,
  peutGererHabilitations,
  peutGererModeles,
  peutRetablirContact,
  peutUtiliserModeles,
  peutVoirCampagne,
  peutVoirDesinscriptions,
  peutVoirDestinataires,
  type CampagneDroits,
  type Profil,
} from "@/server/communication/droits";
import { cibleAudienceSchema } from "@/server/communication/validation/audiences";

const profil = (surcharges: Partial<Profil> = {}): Profil => ({
  ...profilProjet(),
  ...surcharges,
});

const RESPONSABLE = { commission: "transport", role: "RESPONSABLE" } as const;
const MEMBRE = { commission: "transport", role: "MEMBRE" } as const;

const PROFILS = {
  admin: profil({ role: "ADMINISTRATEUR" }),
  habilite: profil({ communication: true }),
  responsable: profil({ appartenances: [RESPONSABLE] }),
  membre: profil({ appartenances: [MEMBRE] }),
  tresorier: profil({ tresorerie: true }),
  communicationMarketing: profil({
    appartenances: [{ commission: "communication-marketing", role: "RESPONSABLE" }],
  }),
};
type Nom = keyof typeof PROFILS;
const NOMS = Object.keys(PROFILS) as Nom[];

const autorises = (regle: (profil: Profil) => boolean) => NOMS.filter((n) => regle(PROFILS[n]));

const campagne = (surcharges: Partial<CampagneDroits> = {}): CampagneDroits => ({
  typeCible: "COMITE",
  commission: null,
  auteurId: "autre-compte",
  statut: "TERMINEE",
  ...surcharges,
});

describe("écrire", () => {
  it.each(["INSCRITS", "CLUBS"] as const)("%s : administrateur et habilité", (typeCible) => {
    expect(autorises((p) => peutEcrire(p, { typeCible, commission: null }))).toEqual([
      "admin",
      "habilite",
    ]);
  });

  it("comité : administrateur, et responsable pour sa seule commission", () => {
    const ecrire = (commission: string | null) =>
      autorises((p) => peutEcrire(p, { typeCible: "COMITE", commission }));
    expect(ecrire(null)).toEqual(["admin"]);
    expect(ecrire("transport")).toEqual(["admin", "responsable"]);
    expect(ecrire("finances")).toEqual(["admin"]);
  });

  it("ne borne à une commission que la cible COMMISSION", () => {
    const droits = (cible: unknown) => cibleDroits(cibleAudienceSchema.parse(cible));
    expect(droits({ type: "COMITE", selection: "COMMISSION", commission: "transport" })).toEqual({
      typeCible: "COMITE",
      commission: "transport",
    });
    for (const cible of [
      { type: "COMITE", selection: "TOUS" },
      { type: "COMITE", selection: "RESPONSABLES" },
      { type: "COMITE", selection: "ROLE", role: "MEMBRE" },
      { type: "INSCRITS" },
      { type: "CLUBS" },
    ]) {
      expect(droits(cible)).toEqual({ typeCible: cible.type, commission: null });
    }
  });
});

describe("historique", () => {
  it("ouvre à tous celui du comité, mais pas ses destinataires", () => {
    const envoyee = campagne({ commission: "transport" });
    expect(autorises((p) => peutVoirCampagne(p, envoyee))).toEqual(NOMS);
    expect(autorises((p) => peutVoirDestinataires(p, envoyee))).toEqual(["admin", "responsable"]);
    expect(autorises((p) => peutGererCampagne(p, envoyee))).toEqual(["admin", "responsable"]);
  });

  it.each(["INSCRITS", "CLUBS"] as const)("%s : administrateur et habilité", (typeCible) => {
    const envoyee = campagne({ typeCible });
    for (const regle of [peutVoirCampagne, peutVoirDestinataires, peutExporterCampagne]) {
      expect(autorises((p) => regle(p, envoyee))).toEqual(["admin", "habilite"]);
    }
  });

  it("laisse l'auteur voir ses destinataires, sans lui rouvrir les inscrits", () => {
    const auteurId = PROFILS.membre.id;
    expect(peutVoirDestinataires(PROFILS.membre, campagne({ auteurId }))).toBe(true);
    expect(peutGererCampagne(PROFILS.membre, campagne({ auteurId }))).toBe(false);
    // Habilitation retirée depuis : plus aucun accès aux coordonnées des inscrits.
    const inscrits = campagne({ typeCible: "INSCRITS", auteurId });
    expect(peutVoirCampagne(PROFILS.membre, inscrits)).toBe(false);
    expect(peutVoirDestinataires(PROFILS.membre, inscrits)).toBe(false);
  });

  it("réserve un brouillon à qui peut l'envoyer et à son auteur", () => {
    const brouillon = campagne({ commission: "transport", statut: "BROUILLON" });
    expect(autorises((p) => peutVoirCampagne(p, brouillon))).toEqual(["admin", "responsable"]);
    expect(
      peutVoirCampagne(PROFILS.membre, { ...brouillon, auteurId: PROFILS.membre.id }),
    ).toBe(true);
  });

  it("n'ouvre pas les coordonnées du comité par l'export", () => {
    expect(autorises((p) => peutExporterCampagne(p, campagne()))).toEqual(["admin"]);
    expect(
      autorises((p) => peutExporterCampagne(p, campagne({ commission: "transport" }))),
    ).toEqual(["admin"]);
  });
});

describe("opérations sans cible", () => {
  it.each([
    ["gérer les modèles", peutGererModeles, ["admin", "habilite"]],
    [
      "utiliser les modèles",
      peutUtiliserModeles,
      ["admin", "habilite", "responsable", "communicationMarketing"],
    ],
    ["voir les désinscriptions", peutVoirDesinscriptions, ["admin", "habilite"]],
    ["désabonner un contact", peutDesabonnerContact, ["admin", "habilite"]],
    ["rétablir un contact", peutRetablirContact, ["admin"]],
    ["gérer les habilitations", peutGererHabilitations, ["admin"]],
  ] as const)("%s", (_nom, regle, attendus) => {
    expect(autorises(regle)).toEqual(attendus);
  });

  it("n'accorde rien à un compte désactivé", () => {
    const eteint = profil({
      role: "ADMINISTRATEUR",
      actif: false,
      communication: true,
      appartenances: [RESPONSABLE],
    });
    const sienne = campagne({ commission: "transport", auteurId: eteint.id });
    expect(peutEcrire(eteint, sienne)).toBe(false);
    expect(peutVoirCampagne(eteint, sienne)).toBe(false);
    expect(peutVoirDestinataires(eteint, sienne)).toBe(false);
    expect(peutExporterCampagne(eteint, sienne)).toBe(false);
    for (const regle of [
      peutGererModeles,
      peutUtiliserModeles,
      peutVoirDesinscriptions,
      peutDesabonnerContact,
      peutRetablirContact,
      peutGererHabilitations,
    ]) {
      expect(regle(eteint)).toBe(false);
    }
    expect(filtreCampagnesVisibles(eteint).OR).toEqual([]);
  });
});

describe("en base", () => {
  beforeEach(viderCommunication);

  it("relit l'habilitation avec le profil, et filtre comme `peutVoirCampagne`", async () => {
    const comptes = [
      await administrateur(),
      await habilite(),
      await responsable("transport"),
      await membre("transport"),
    ];
    const cibles: [TypeCible, string | null][] = [
      ...TYPES_CIBLE.map((type): [TypeCible, null] => [type, null]),
      ["COMITE", "transport"],
      ["COMITE", "finances"],
    ];
    const donnees = comptes.flatMap(({ id: auteurId }) =>
      cibles.flatMap(([typeCible, commission]) =>
        STATUTS_CAMPAGNE.map((statut: StatutCampagne) => ({
          nom: "Campagne fictive",
          canal: "EMAIL" as const,
          categorie: "PRATIQUE" as const,
          corps: "Bonjour.",
          filtres: cibleAudienceSchema.parse({ type: "INSCRITS", formules: ["SIMPLE"] }),
          typeCible,
          commission,
          auteurId,
          statut,
        })),
      ),
    );
    await db.campagne.createMany({ data: donnees });
    const toutes = await db.campagne.findMany({ orderBy: { id: "asc" } });

    for (const compte of comptes) {
      const acteur = await profilDe(compte);
      const visibles = await db.campagne.findMany({
        where: filtreCampagnesVisibles(acteur),
        orderBy: { id: "asc" },
        select: { id: true },
      });
      const attendues = toutes.filter((c) => peutVoirCampagne(acteur, c));
      expect(visibles.map(({ id }) => id)).toEqual(attendues.map(({ id }) => id));
    }
    expect(peutEcrire(await profilDe(comptes[1]), { typeCible: "CLUBS", commission: null })).toBe(
      true,
    );

    // La cible enregistrée se relit à l'identique avec son schéma.
    const relue = cibleAudienceSchema.parse(toutes[0].filtres);
    expect(relue).toEqual({
      type: "INSCRITS",
      destinataires: "TOUS",
      statuts: [],
      formules: ["SIMPLE"],
      qualites: [],
      joursArrivee: [],
      hebergements: [],
    });
  });
});

describe("cible d'une campagne", () => {
  it("accepte les filtres d'un formulaire", () => {
    expect(
      cibleAudienceSchema.parse({
        type: "INSCRITS",
        statuts: "PAYE",
        formules: ["SIMPLE", "SIMPLE"],
        club: "  ",
        besoinNavette: "true",
        apresMidiBogats: false,
      }),
    ).toMatchObject({
      statuts: ["PAYE"],
      formules: ["SIMPLE"],
      club: undefined,
      besoinNavette: true,
      apresMidiBogats: false,
    });
  });

  it.each([
    ["type inconnu", { type: "CONTACTS" }],
    ["filtre mal nommé", { type: "INSCRITS", formule: "SIMPLE" }],
    ["valeur inconnue", { type: "INSCRITS", formules: ["AUTRE"] }],
    ["filtre d'une autre cible", { type: "CLUBS", formules: ["SIMPLE"] }],
    ["sélection absente", { type: "COMITE" }],
    ["commission absente", { type: "COMITE", selection: "COMMISSION" }],
    ["commission inconnue", { type: "COMITE", selection: "COMMISSION", commission: "x" }],
    ["commission superflue", { type: "COMITE", selection: "TOUS", commission: "transport" }],
    ["rien", undefined],
  ])("refuse : %s", (_nom, cible) => {
    expect(cibleAudienceSchema.safeParse(cible).success).toBe(false);
  });
});
