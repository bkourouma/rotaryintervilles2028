import { administrateur, arreteComptes, profil, viderBudget } from "./helpers";

import { beforeEach, describe, expect, it } from "vitest";

import { CATEGORIES_RECETTE_INITIALES, cleCategorieRecette } from "@/server/budget/constantes";
import * as droits from "@/server/budget/droits";
import type { ProfilSponsoring, RecetteDroits } from "@/server/budget/droits";
import { db } from "@/server/db";
import type { DocumentDroits } from "@/server/documents/droits";

const COMPTES = {
  admin: profil({ id: "admin", role: "ADMINISTRATEUR" }),
  tresorier: profil({ id: "tresorier", tresorerie: true }),
  habilite: profil({ id: "habilite", sponsoring: true }),
  /** Responsable de la commission Finances, sans l'habilitation. */
  responsable: profil({
    id: "responsable",
    appartenances: [{ commission: "finances", role: "RESPONSABLE" }],
  }),
  simple: profil({ id: "simple" }),
  /** Tous les titres, mais désactivé. */
  inactif: profil({
    id: "inactif",
    role: "ADMINISTRATEUR",
    tresorerie: true,
    sponsoring: true,
    actif: false,
  }),
} satisfies Record<string, ProfilSponsoring>;
type Nom = keyof typeof COMPTES;

/** Noms des comptes autorisés par une règle. */
const autorises = (regle: (compte: ProfilSponsoring) => boolean) =>
  (Object.keys(COMPTES) as Nom[]).filter((nom) => regle(COMPTES[nom]));

const ACTIFS: Nom[] = ["admin", "tresorier", "habilite", "responsable", "simple"];
const FINANCES: Nom[] = ["admin", "tresorier"];

const recette = (surcharges: Partial<RecetteDroits> = {}): RecetteDroits => ({
  saisieParId: "auteur",
  modifieeParId: null,
  valideeParId: null,
  annuleeLe: null,
  ...surcharges,
});
const validee = recette({ valideeParId: "valideur" });
const annulee = recette({ valideeParId: "valideur", annuleeLe: new Date() });

describe("rapports et paramètres", () => {
  it.each([
    ["voir les rapports", droits.peutVoirRapports, ACTIFS],
    ["exporter les rapports", droits.peutExporterRapports, ACTIFS],
    ["voir le détail du sponsoring", droits.peutVoirDetailSponsoring, ["admin", "habilite"]],
    ["saisir une recette", droits.peutSaisirRecette, FINANCES],
    ["gérer les prévisions", droits.peutGererPrevisions, FINANCES],
    ["régler exercice et catégories", droits.peutReglerBudget, ["admin"]],
    ["arrêter les comptes", droits.peutArreterComptes, ["admin"]],
  ] as const)("%s", (_, regle, attendus) => {
    expect(autorises(regle)).toEqual(attendus);
  });
});

describe("recettes saisies à la main", () => {
  it("se modifient et se suppriment jusqu'à la validation", () => {
    for (const regle of [droits.peutModifierRecette, droits.peutSupprimerRecette]) {
      expect(autorises((c) => regle(c, recette()))).toEqual(FINANCES);
      expect(autorises((c) => regle(c, validee))).toEqual([]);
      expect(autorises((c) => regle(c, annulee))).toEqual([]);
    }
  });

  it("ne se valident jamais par qui les a saisies ou modifiées", () => {
    const peut = (etat: RecetteDroits) => autorises((c) => droits.peutValiderRecette(c, etat));
    expect(peut(recette())).toEqual(FINANCES);
    expect(peut(recette({ saisieParId: "admin" }))).toEqual(["tresorier"]);
    expect(peut(recette({ saisieParId: "tresorier" }))).toEqual(["admin"]);
    expect(peut(recette({ saisieParId: "admin", modifieeParId: "tresorier" }))).toEqual([]);
    expect(peut(validee)).toEqual([]);
    expect(peut(annulee)).toEqual([]);
  });

  it("ne s'annulent qu'une fois validées, par un administrateur", () => {
    const peut = (etat: RecetteDroits) => autorises((c) => droits.peutAnnulerRecette(c, etat));
    expect(peut(validee)).toEqual(["admin"]);
    expect(peut(recette())).toEqual([]);
    expect(peut(annulee)).toEqual([]);
  });

  it("n'acceptent comme justificatif qu'un document visible du compte", () => {
    const document: DocumentDroits = {
      commission: null,
      auteurId: "auteur",
      statut: "VALIDE",
      visibilite: "RESTREINT",
      supprimeLe: null,
      acces: [{ compteId: "simple" }],
    };
    const peut = (d: DocumentDroits) => autorises((c) => droits.peutUtiliserJustificatif(c, d));
    expect(peut(document)).toEqual(["admin"]);
    expect(peut({ ...document, visibilite: "COMITE" })).toEqual(FINANCES);
    expect(peut({ ...document, visibilite: "COMITE", supprimeLe: new Date() })).toEqual([]);
  });
});

describe("migration", () => {
  // Lue avant tout vidage : ce sont bien les lignes insérées par la migration.
  it("crée les catégories de recettes attendues", async () => {
    const enBase = await db.categorieRecette.findMany({ orderBy: { id: "asc" } });
    expect(enBase).toEqual(
      [...CATEGORIES_RECETTE_INITIALES]
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((categorie) => ({ ...categorie, active: true })),
    );
    for (const { libelle, cle } of CATEGORIES_RECETTE_INITIALES) {
      expect(cleCategorieRecette(libelle)).toBe(cle);
    }
  });

  describe("arrêté des comptes", () => {
    beforeEach(viderBudget);

    it("ne se modifie pas, même par une écriture directe en base", async () => {
      const { id: creeParId } = await administrateur();
      const arrete = await arreteComptes({ creeParId, note: "Note fictive" });
      const { id } = arrete;
      await expect(
        db.arreteComptes.update({ where: { id }, data: { note: "Autre" } }),
      ).rejects.toThrow();
      await expect(
        db.$executeRaw`UPDATE "ArreteComptes" SET "contenu" = '[]' WHERE "id" = ${id}`,
      ).rejects.toThrow();
      expect(await db.arreteComptes.findUnique({ where: { id } })).toEqual(arrete);
    });
  });
});
