import {
  activite,
  compte,
  document,
  dossierDocument,
  lienDocument,
  profil,
  profilDe,
  versionDocument,
  viderDocuments,
} from "./helpers";

import { beforeEach, describe, expect, it } from "vitest";

import * as enums from "@/generated/prisma/enums";
import { db } from "@/server/db";
import * as constantes from "@/server/documents/constantes";
import * as droits from "@/server/documents/droits";
import type { DocumentDroits } from "@/server/documents/droits";
import {
  espaceSchema,
  nomDossierSchema,
  visibiliteDocumentSchema,
} from "@/server/documents/validation/commun";
import type { ActiviteDroits, Profil } from "@/server/projet/droits";
import { IDS_COMMISSION } from "@/server/projet/referentiel";

const ici = "transport";
const ailleurs = "protocole";
const COMMUN = { commission: null };
const ICI = { commission: ici };
const AILLEURS = { commission: ailleurs };

// Un compte par titre. Sauf mention contraire, l'auteur d'essai est « auteur ».
const COMPTES = {
  admin: profil({ id: "admin", role: "ADMINISTRATEUR" }),
  responsable: profil({
    id: "responsable",
    appartenances: [{ commission: ici, role: "RESPONSABLE" }],
  }),
  auteur: profil({ id: "auteur", appartenances: [{ commission: ici, role: "MEMBRE" }] }),
  membre: profil({ id: "membre", appartenances: [{ commission: ici, role: "MEMBRE" }] }),
  /** Autorisé nommément sur les documents RESTREINT, sans être de la commission. */
  nomme: profil({ id: "nomme" }),
  /** Responsable d'une autre commission ; habilité « trésorerie ». */
  autre: profil({
    id: "autre",
    tresorerie: true,
    appartenances: [{ commission: ailleurs, role: "RESPONSABLE" }],
  }),
  /** Auteur sorti de la commission. */
  sorti: profil({ id: "sorti" }),
  /** Tous les titres, mais désactivé. */
  inactif: profil({
    id: "inactif",
    role: "ADMINISTRATEUR",
    tresorerie: true,
    actif: false,
    appartenances: [{ commission: ici, role: "RESPONSABLE" }],
  }),
} satisfies Record<string, Profil>;
type Nom = keyof typeof COMPTES;

const ACTIFS = (Object.keys(COMPTES) as Nom[]).filter((nom) => nom !== "inactif");
const MEMBRES: Nom[] = ["admin", "responsable", "auteur", "membre"];
const GESTION: Nom[] = ["admin", "responsable"];
const ADMIN: Nom[] = ["admin"];
const PERSONNE: Nom[] = [];

const doc = (surcharges: Partial<DocumentDroits> = {}): DocumentDroits => ({
  commission: ici,
  auteurId: "auteur",
  statut: "BROUILLON",
  visibilite: "COMMISSION",
  supprimeLe: null,
  acces: [{ compteId: "nomme" }, { compteId: "inactif" }],
  ...surcharges,
});
const VALIDE = { statut: "VALIDE" } as const;
const ARCHIVE = { statut: "ARCHIVE" } as const;
const RESTREINT = { visibilite: "RESTREINT" } as const;
const COMITE = { visibilite: "COMITE" } as const;
const ESPACE_COMMUN = { commission: null, ...COMITE } as const;
const JETE = { supprimeLe: new Date("2027-03-01T10:00:00Z") };
const act = (surcharges: Partial<ActiviteDroits> = {}): ActiviteDroits => ({
  commission: ici,
  statut: "EN_COURS",
  responsableId: "membre",
  participants: [],
  ...surcharges,
});

type Cas = [cas: string, regle: (p: Profil) => boolean, permis: Nom[]];

/** Pour chaque cas, la liste EXACTE des comptes admis : tous les autres sont refusés. */
const REGLES: Record<string, Cas[]> = {
  peutVoirEspace: [
    ["commission", (p) => droits.peutVoirEspace(p, ICI), MEMBRES],
    ["commun", (p) => droits.peutVoirEspace(p, COMMUN), ACTIFS],
  ],
  peutDeposer: [
    ["commission", (p) => droits.peutDeposer(p, ICI), MEMBRES],
    ["commun", (p) => droits.peutDeposer(p, COMMUN), ACTIFS],
  ],
  peutDeposerAvecVisibilite: [
    [
      "commission, par défaut",
      (p) => droits.peutDeposerAvecVisibilite(p, ICI, "COMMISSION"),
      MEMBRES,
    ],
    ["commission, comité", (p) => droits.peutDeposerAvecVisibilite(p, ICI, "COMITE"), GESTION],
    [
      "commission, restreint",
      (p) => droits.peutDeposerAvecVisibilite(p, ICI, "RESTREINT"),
      GESTION,
    ],
    ["commun, par défaut", (p) => droits.peutDeposerAvecVisibilite(p, COMMUN, "COMITE"), ACTIFS],
    ["commun, restreint", (p) => droits.peutDeposerAvecVisibilite(p, COMMUN, "RESTREINT"), ADMIN],
    [
      "commun, commission",
      (p) => droits.peutDeposerAvecVisibilite(p, COMMUN, "COMMISSION"),
      PERSONNE,
    ],
  ],
  peutModifierDossiers: [
    ["commission", (p) => droits.peutModifierDossiers(p, ICI), MEMBRES],
    ["commun", (p) => droits.peutModifierDossiers(p, COMMUN), ACTIFS],
  ],
  peutDeplacerDossier: [
    ["même espace", (p) => droits.peutDeplacerDossier(p, ICI, ICI), MEMBRES],
    ["vers l'espace commun", (p) => droits.peutDeplacerDossier(p, ICI, COMMUN), GESTION],
    ["vers une autre commission", (p) => droits.peutDeplacerDossier(p, ICI, AILLEURS), ADMIN],
    ["hors de l'espace commun", (p) => droits.peutDeplacerDossier(p, COMMUN, ICI), ADMIN],
  ],
  peutSupprimerDossier: [
    [
      "commission",
      (p) => droits.peutSupprimerDossier(p, { ...ICI, auteurId: "auteur" }),
      [...GESTION, "auteur"],
    ],
    [
      "commission, auteur sorti",
      (p) => droits.peutSupprimerDossier(p, { ...ICI, auteurId: "sorti" }),
      GESTION,
    ],
    [
      "commun",
      (p) => droits.peutSupprimerDossier(p, { ...COMMUN, auteurId: "autre" }),
      ["admin", "autre"],
    ],
  ],

  peutVoirDocument: [
    ["comité", (p) => droits.peutVoirDocument(p, doc({ ...COMITE, ...VALIDE })), ACTIFS],
    ["commission", (p) => droits.peutVoirDocument(p, doc(VALIDE)), MEMBRES],
    [
      "restreint",
      (p) => droits.peutVoirDocument(p, doc({ ...RESTREINT, ...VALIDE })),
      [...GESTION, "nomme"],
    ],
    [
      "restreint, espace commun",
      (p) => droits.peutVoirDocument(p, doc({ ...COMMUN, ...RESTREINT, ...VALIDE })),
      ["admin", "nomme"],
    ],
    [
      "brouillon restreint",
      (p) => droits.peutVoirDocument(p, doc(RESTREINT)),
      [...GESTION, "nomme"],
    ],
    [
      "brouillon d'un auteur sorti",
      (p) => droits.peutVoirDocument(p, doc({ auteurId: "sorti" })),
      MEMBRES,
    ],
    [
      "brouillon d'un compte désactivé",
      (p) => droits.peutVoirDocument(p, doc({ auteurId: "inactif" })),
      MEMBRES,
    ],
    [
      "validé d'un auteur sorti",
      (p) => droits.peutVoirDocument(p, doc({ ...VALIDE, auteurId: "sorti" })),
      MEMBRES,
    ],
    ["en corbeille", (p) => droits.peutVoirDocument(p, doc({ ...COMITE, ...JETE })), PERSONNE],
  ],
  peutModifierDocument: [
    ["brouillon", (p) => droits.peutModifierDocument(p, doc()), MEMBRES],
    ["brouillon visible du comité", (p) => droits.peutModifierDocument(p, doc(COMITE)), MEMBRES],
    [
      "brouillon restreint",
      (p) => droits.peutModifierDocument(p, doc(RESTREINT)),
      GESTION,
    ],
    [
      "brouillon d'un auteur sorti",
      (p) => droits.peutModifierDocument(p, doc({ auteurId: "sorti" })),
      MEMBRES,
    ],
    [
      "brouillon visible du comité d'un auteur sorti",
      (p) => droits.peutModifierDocument(p, doc({ ...COMITE, auteurId: "sorti" })),
      MEMBRES,
    ],
    ["brouillon commun", (p) => droits.peutModifierDocument(p, doc(ESPACE_COMMUN)), ACTIFS],
    ["validé", (p) => droits.peutModifierDocument(p, doc(VALIDE)), GESTION],
    [
      "validé, commun",
      (p) => droits.peutModifierDocument(p, doc({ ...ESPACE_COMMUN, ...VALIDE })),
      ADMIN,
    ],
    ["archivé", (p) => droits.peutModifierDocument(p, doc(ARCHIVE)), PERSONNE],
    ["en corbeille", (p) => droits.peutModifierDocument(p, doc(JETE)), PERSONNE],
  ],
  peutAjouterVersion: [
    ["brouillon", (p) => droits.peutAjouterVersion(p, doc()), MEMBRES],
    ["brouillon restreint", (p) => droits.peutAjouterVersion(p, doc(RESTREINT)), GESTION],
    ["validé", (p) => droits.peutAjouterVersion(p, doc(VALIDE)), GESTION],
    ["archivé", (p) => droits.peutAjouterVersion(p, doc(ARCHIVE)), PERSONNE],
  ],
  peutChangerStatutDocument: [
    ["commission", (p) => droits.peutChangerStatutDocument(p, doc()), GESTION],
    ["archivé", (p) => droits.peutChangerStatutDocument(p, doc(ARCHIVE)), GESTION],
    ["commun", (p) => droits.peutChangerStatutDocument(p, doc(ESPACE_COMMUN)), ADMIN],
    ["en corbeille", (p) => droits.peutChangerStatutDocument(p, doc(JETE)), PERSONNE],
  ],
  peutChangerVisibilite: [
    ["accès nommés", (p) => droits.peutChangerVisibilite(p, doc(RESTREINT)), GESTION],
    ["vers comité", (p) => droits.peutChangerVisibilite(p, doc(), "COMITE"), GESTION],
    ["commun", (p) => droits.peutChangerVisibilite(p, doc(ESPACE_COMMUN), "RESTREINT"), ADMIN],
    [
      "commun, vers commission",
      (p) => droits.peutChangerVisibilite(p, doc(ESPACE_COMMUN), "COMMISSION"),
      PERSONNE,
    ],
    ["en corbeille", (p) => droits.peutChangerVisibilite(p, doc(JETE)), PERSONNE],
  ],
  peutDeplacerDocument: [
    ["même espace", (p) => droits.peutDeplacerDocument(p, doc(), ICI), MEMBRES],
    ["même espace, validé", (p) => droits.peutDeplacerDocument(p, doc(VALIDE), ICI), GESTION],
    ["vers l'espace commun", (p) => droits.peutDeplacerDocument(p, doc(), COMMUN), GESTION],
    [
      "restreint, vers l'espace commun",
      (p) => droits.peutDeplacerDocument(p, doc(RESTREINT), COMMUN),
      GESTION,
    ],
    ["vers une autre commission", (p) => droits.peutDeplacerDocument(p, doc(), AILLEURS), ADMIN],
    [
      "hors de l'espace commun",
      (p) => droits.peutDeplacerDocument(p, doc(ESPACE_COMMUN), ICI),
      ADMIN,
    ],
  ],

  peutLierDocument: [
    [
      "activité",
      (p) => droits.peutLierDocument(p, doc(), { activite: act() }),
      [...GESTION, "membre"],
    ],
    [
      "document invisible pour qui peut joindre",
      (p) => droits.peutLierDocument(p, doc({ ...RESTREINT, ...VALIDE }), { activite: act() }),
      GESTION,
    ],
    [
      "compte rendu validé",
      (p) => droits.peutLierDocument(p, doc(), { compteRendu: { ...ICI, statut: "VALIDE" } }),
      PERSONNE,
    ],
    ["sans cible", (p) => droits.peutLierDocument(p, doc(), {}), PERSONNE],
  ],
  peutDelierDocument: [
    [
      "activité",
      (p) => droits.peutDelierDocument(p, doc(), { activite: act() }),
      [...GESTION, "membre"],
    ],
  ],

  peutSupprimerDocument: [
    ["brouillon", (p) => droits.peutSupprimerDocument(p, doc()), [...GESTION, "auteur"]],
    ["brouillon restreint", (p) => droits.peutSupprimerDocument(p, doc(RESTREINT)), GESTION],
    ["validé", (p) => droits.peutSupprimerDocument(p, doc(VALIDE)), GESTION],
    [
      "brouillon visible du comité d'un auteur sorti",
      (p) => droits.peutSupprimerDocument(p, doc({ ...COMITE, auteurId: "sorti" })),
      GESTION,
    ],
    [
      "brouillon commun",
      (p) => droits.peutSupprimerDocument(p, doc(ESPACE_COMMUN)),
      ["admin", "auteur"],
    ],
    ["déjà en corbeille", (p) => droits.peutSupprimerDocument(p, doc(JETE)), PERSONNE],
  ],
  peutVoirEnCorbeille: [
    ["en corbeille", (p) => droits.peutVoirEnCorbeille(p, doc(JETE)), [...GESTION, "auteur"]],
    [
      "restreint, auteur non désigné",
      (p) => droits.peutVoirEnCorbeille(p, doc({ ...RESTREINT, ...JETE })),
      GESTION,
    ],
    ["en place", (p) => droits.peutVoirEnCorbeille(p, doc()), PERSONNE],
    [
      "visible du comité, auteur sorti",
      (p) => droits.peutVoirEnCorbeille(p, doc({ ...COMITE, ...JETE, auteurId: "sorti" })),
      GESTION,
    ],
  ],
  peutRestaurerDocument: [
    [
      "le dernier jour",
      (p) => droits.peutRestaurerDocument(p, doc(JETE), "2027-03-31"),
      [...GESTION, "auteur"],
    ],
    [
      "commun",
      (p) => droits.peutRestaurerDocument(p, doc({ ...ESPACE_COMMUN, ...JETE }), "2027-03-02"),
      ["admin", "auteur"],
    ],
    [
      "auteur sorti de la commission",
      (p) => droits.peutRestaurerDocument(p, doc({ auteurId: "sorti", ...JETE }), "2027-03-02"),
      GESTION,
    ],
    [
      "délai passé",
      (p) => droits.peutRestaurerDocument(p, doc(JETE), "2027-04-01"),
      PERSONNE,
    ],
    ["en place", (p) => droits.peutRestaurerDocument(p, doc()), PERSONNE],
  ],
  peutPurgerDocument: [
    ["délai passé", (p) => droits.peutPurgerDocument(p, doc(JETE), "2027-04-01"), ADMIN],
    [
      "encore restaurable",
      (p) => droits.peutPurgerDocument(p, doc(JETE), "2027-03-31"),
      PERSONNE,
    ],
    ["en place", (p) => droits.peutPurgerDocument(p, doc(), "2040-01-01"), PERSONNE],
  ],

  peutVoirJournalDocument: [
    ["commission", (p) => droits.peutVoirJournalDocument(p, doc()), GESTION],
    ["commun", (p) => droits.peutVoirJournalDocument(p, doc(ESPACE_COMMUN)), ADMIN],
    ["en corbeille", (p) => droits.peutVoirJournalDocument(p, doc(JETE)), GESTION],
  ],
  peutVoirJournalGeneral: [["tous", droits.peutVoirJournalGeneral, ADMIN]],
};

describe("règles", () => {
  const cas = Object.entries(REGLES).flatMap(([regle, liste]) =>
    liste.map(([nom, evaluer, permis]) => ({ titre: `${regle} : ${nom}`, evaluer, permis })),
  );

  it.each(cas)("$titre", ({ evaluer, permis }) => {
    const admis = Object.entries(COMPTES)
      .filter(([, compte]) => evaluer(compte))
      .map(([nom]) => nom);
    expect(admis.sort()).toEqual([...permis].sort());
  });

  it("couvre toutes les règles, avec un cas permis et un cas refusé", () => {
    const exportees = Object.keys(droits).filter((nom) => nom.startsWith("peut"));
    expect(Object.keys(REGLES).sort()).toEqual(exportees.sort());
    for (const [regle, liste] of Object.entries(REGLES)) {
      expect(
        liste.some(([, , permis]) => permis.length > 0),
        regle,
      ).toBe(true);
    }
  });

  it("donne les espaces à parcourir", () => {
    expect(droits.espacesVisibles(COMPTES.admin)).toEqual(IDS_COMMISSION);
    expect(droits.espacesVisibles(COMPTES.membre)).toEqual([ici]);
    expect(droits.espacesVisibles(COMPTES.nomme)).toEqual([]);
  });
});

describe("en base", () => {
  beforeEach(viderDocuments);

  it("filtre les listes et la corbeille exactement comme les règles", async () => {
    const [chef, auteur, nomme] = [
      await compte({ appartenances: [{ commission: ici, role: "RESPONSABLE" }] }),
      await compte({ appartenances: [{ commission: ici }] }),
      await compte(),
    ];
    const admin = await compte({ role: "ADMINISTRATEUR" });
    const parti = await compte({ role: "ADMINISTRATEUR", actif: false });
    for (const commission of [null, ici, ailleurs] as const) {
      for (const visibilite of constantes.visibilitesPossibles(commission)) {
        for (const statut of constantes.STATUTS_DOCUMENT) {
          for (const supprimeLe of [null, new Date()]) {
            for (const [auteurId, acces] of [
              [auteur.id, []],
              [parti.id, [nomme.id, parti.id]],
            ] as const) {
              await db.document.create({
                data: {
                  titre: "Document fictif",
                  commission,
                  visibilite,
                  statut,
                  supprimeLe,
                  auteurId,
                  acces: { create: acces.map((compteId) => ({ compteId })) },
                },
              });
            }
          }
        }
      }
    }
    const tous = await db.document.findMany({
      select: { id: true, ...droits.CHAMPS_DROITS_DOCUMENT },
    });
    const ids = (liste: { id: string }[]) => liste.map(({ id }) => id).sort();

    const verifierFiltres = async () => {
      for (const cible of [admin, chef, auteur, nomme, parti]) {
        const p = await profilDe(cible);
        const visibles = await db.document.findMany({ where: droits.filtreDocumentsVisibles(p) });
        expect(ids(visibles)).toEqual(ids(tous.filter((d) => droits.peutVoirDocument(p, d))));
        const jetes = await db.document.findMany({ where: droits.filtreCorbeille(p) });
        expect(ids(jetes)).toEqual(ids(tous.filter((d) => droits.peutVoirEnCorbeille(p, d))));
      }
    };
    await verifierFiltres();
    const nombre = async (cible: { id: string }) =>
      db.document.count({ where: droits.filtreDocumentsVisibles(await profilDe(cible)) });
    expect(await nombre(admin)).toBe(tous.length / 2);
    expect(await nombre(parti)).toBe(0);
    // COMITE : 3 espaces × 3 statuts × 2 ; RESTREINT nommé : 3 espaces × 3 statuts.
    expect(await nombre(nomme)).toBe(27);

    // L'auteur sort de la commission : ses documents réservés ne lui sont plus rendus.
    await db.appartenanceCommission.deleteMany({ where: { compteId: auteur.id } });
    await verifierFiltres();
    // Il ne lui reste que les documents COMITE : 3 espaces × 3 statuts × 2 auteurs.
    // En corbeille, seulement ceux de l'espace commun, où il peut encore écrire.
    expect(await nombre(auteur)).toBe(18);
    expect(
      await db.document.count({
        where: droits.filtreCorbeille(await profilDe(auteur)),
      }),
    ).toBe(3);
  }, 20_000);

  it("restaure une version sans copier le fichier, et protège les versions", async () => {
    const { id: auteurId } = await compte();
    const { id, versions } = await document({ auteurId });
    await versionDocument({ documentId: id, auteurId });
    const reprise = await versionDocument({
      documentId: id,
      auteurId,
      fichierId: versions[0].fichierId,
      restaureeDe: 1,
    });
    expect(reprise.numero).toBe(3);
    expect(reprise.fichier.nomStockage).toBe(versions[0].fichier.nomStockage);
    expect(await db.fichierDocument.count()).toBe(2);
    await expect(db.document.delete({ where: { id } })).rejects.toMatchObject({ code: "P2003" });
    await expect(
      db.versionDocument.create({
        data: { documentId: id, auteurId, numero: 3, fichierId: reprise.fichierId },
      }),
    ).rejects.toMatchObject({ code: "P2002" });
  });

  it("ne lie qu'une fois un document à une cible, et se vide avec des sous-dossiers", async () => {
    const { id: auteurId } = await compte();
    const parent = await dossierDocument({ auteurId });
    const enfant = await dossierDocument({ auteurId, parentId: parent.id });
    const range = await document({ auteurId, dossierId: enfant.id });
    const cible = await activite({ auteurId });
    const lien = { documentId: range.id, activiteId: cible.id, auteurId };
    await lienDocument(lien);
    await expect(lienDocument(lien)).rejects.toMatchObject({ code: "P2002" });
    await expect(
      db.dossierDocument.delete({ where: { id: parent.id } }),
    ).rejects.toMatchObject({ code: "P2003" });
    await viderDocuments();
    expect(await db.dossierDocument.count()).toBe(0);
    expect(await db.compteComite.count()).toBe(0);
  });
});

describe("constantes et validation", () => {
  it.each([
    ["StatutDocument", constantes.STATUTS_DOCUMENT, constantes.LIBELLES_STATUT_DOCUMENT],
    [
      "VisibiliteDocument",
      constantes.VISIBILITES_DOCUMENT,
      constantes.LIBELLES_VISIBILITE_DOCUMENT,
    ],
    ["EvenementDocument", constantes.EVENEMENTS_DOCUMENT, constantes.LIBELLES_EVENEMENT_DOCUMENT],
  ] as const)("%s concorde avec Prisma", (nom, valeurs, libelles) => {
    expect([...valeurs]).toEqual(Object.values(enums[nom]));
    expect(Object.keys(libelles).sort()).toEqual([...valeurs].sort());
  });

  it("lit un espace et un nom de dossier", () => {
    expect(espaceSchema.parse("commun")).toBeNull();
    expect(espaceSchema.parse(ici)).toBe(ici);
    expect(espaceSchema.safeParse("inconnu").success).toBe(false);
    expect(espaceSchema.safeParse(null).success).toBe(false);
    expect(visibiliteDocumentSchema.safeParse("PUBLIC").success).toBe(false);
    expect(nomDossierSchema.parse(" Contrats 2027 ")).toBe("Contrats 2027");
    for (const nom of ["", "a/b", "..\\b", "a\u0000b"]) {
      expect(nomDossierSchema.safeParse(nom).success).toBe(false);
    }
  });
});
