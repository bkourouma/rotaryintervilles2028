import {
  administrateur,
  habiliteSponsoring,
  profil,
  profilDe,
  sansCommission,
  seConnecter,
  viderSponsors,
} from "./helpers";
import { profil as profilProjet } from "../projet/helpers";

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DocumentDroits } from "@/server/documents/droits";
import { identifiantSchema } from "@/server/projet/validation/commun";
import { avecProfilSponsoring, avecToutProfil, lectureSponsoring } from "@/server/sponsors/action";
import { cleEntreprise, cleRelance, motifObligatoire } from "@/server/sponsors/constantes";
import * as droits from "@/server/sponsors/droits";
import type { ProfilSponsoring, VersementDroits } from "@/server/sponsors/droits";

vi.mock("next/headers", async () => (await import("./helpers")).enTetesSimules);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const COMPTES = {
  admin: profil({ id: "admin", role: "ADMINISTRATEUR" }),
  habilite: profil({ id: "habilite", sponsoring: true }),
  tresorier: profil({ id: "tresorier", tresorerie: true }),
  /** Responsable de la commission Sponsoring & partenariats, sans l'habilitation. */
  responsable: profil({
    id: "responsable",
    appartenances: [{ commission: "sponsoring-partenariats", role: "RESPONSABLE" }],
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

const HABILITES: Nom[] = ["admin", "habilite"];
const ACTIFS: Nom[] = ["admin", "habilite", "tresorier", "responsable", "simple"];

const versement = (surcharges: Partial<VersementDroits> = {}): VersementDroits => ({
  montantRecuFcfa: 100,
  recuSaisiParId: "auteur",
  recuModifieParId: null,
  valideParId: null,
  annuleLe: null,
  ...surcharges,
});
const attendu = versement({ montantRecuFcfa: null, recuSaisiParId: null });
const valide = versement({ valideParId: "valideur" });
const annule = versement({ valideParId: "valideur", annuleLe: new Date() });

describe("accès au module", () => {
  it.each([
    ["voir", droits.peutVoirSponsors, HABILITES],
    ["gérer", droits.peutGererSponsors, HABILITES],
    ["importer", droits.peutImporterSponsors, HABILITES],
    ["exporter", droits.peutExporterSponsors, HABILITES],
    ["être chargé d'un dossier", droits.peutEtreCharge, HABILITES],
    ["régler l'objectif", droits.peutReglerObjectif, ["admin"]],
    ["gérer l'habilitation", droits.peutGererHabilitationSponsoring, ["admin"]],
    ["voir l'indicateur agrégé", droits.peutVoirIndicateurSponsoring, ACTIFS],
  ] as const)("%s", (_, regle, attendus) => {
    expect(autorises(regle)).toEqual(attendus);
  });

  it("n'habilite pas un profil qui ne porte pas l'habilitation", () => {
    expect(droits.versProfilSponsoring(COMPTES.habilite).sponsoring).toBe(true);
    expect(droits.versProfilSponsoring(profilProjet({ role: "MEMBRE" })).sponsoring).toBe(false);
  });
});

describe("versements", () => {
  it("se modifient et se suppriment jusqu'à la validation", () => {
    for (const regle of [droits.peutModifierVersement, droits.peutSupprimerVersement]) {
      expect(autorises((c) => regle(c, attendu))).toEqual(HABILITES);
      expect(autorises((c) => regle(c, versement()))).toEqual(HABILITES);
      expect(autorises((c) => regle(c, valide))).toEqual([]);
      expect(autorises((c) => regle(c, annule))).toEqual([]);
    }
  });

  it("se valident une fois, après réception", () => {
    const peut = (etat: VersementDroits) => autorises((c) => droits.peutValiderVersement(c, etat));
    expect(peut(versement())).toEqual(HABILITES);
    expect(peut(attendu)).toEqual([]);
    expect(peut(versement({ recuSaisiParId: null }))).toEqual([]);
    expect(peut(valide)).toEqual([]);
    expect(peut(annule)).toEqual([]);
  });

  it("ne se valident jamais par qui a saisi ou modifié la réception", () => {
    const peut = (etat: VersementDroits) => autorises((c) => droits.peutValiderVersement(c, etat));
    expect(peut(versement({ recuSaisiParId: "admin" }))).toEqual(["habilite"]);
    expect(peut(versement({ recuModifieParId: "admin" }))).toEqual(["habilite"]);
    expect(peut(versement({ recuSaisiParId: "habilite" }))).toEqual(["admin"]);
    expect(peut(versement({ recuSaisiParId: "admin", recuModifieParId: "habilite" }))).toEqual([]);
  });

  it("s'annulent une seule fois, quel que soit l'état, par un administrateur", () => {
    const peut = (etat: VersementDroits) => autorises((c) => droits.peutAnnulerVersement(c, etat));
    expect(peut(valide)).toEqual(["admin"]);
    expect(peut(versement())).toEqual(["admin"]);
    expect(peut(attendu)).toEqual(["admin"]);
    expect(peut(annule)).toEqual([]);
  });
});

describe("justificatifs et preuves", () => {
  const contrepartie = { id: "contrepartie" };
  const joindre = (parent: droits.ParentPieceSponsorDroits) =>
    autorises((c) => droits.peutJoindrePieceSponsor(c, parent));
  const retirer = (parent: droits.ParentPieceSponsorDroits, retireeLe: Date | null = null) =>
    autorises((c) => droits.peutRetirerPieceSponsor(c, { ...parent, retireeLe }));

  it("se lisent par les seuls habilités, sauf une fois retirés", () => {
    const voir = (retireeLe: Date | null) =>
      autorises((c) => droits.peutVoirPieceSponsor(c, { retireeLe }));
    expect(voir(null)).toEqual(HABILITES);
    expect(voir(new Date())).toEqual([]);
  });

  it("s'ajoutent et se retirent jusqu'à la validation du versement", () => {
    for (const parent of [{ versement: attendu }, { versement: versement() }, { contrepartie }]) {
      expect(joindre(parent)).toEqual(HABILITES);
      expect(retirer(parent)).toEqual(HABILITES);
      expect(retirer(parent, new Date())).toEqual([]);
    }
    for (const parent of [{ versement: valide }, { versement: annule }]) {
      expect(joindre(parent)).toEqual([]);
      expect(retirer(parent)).toEqual([]);
    }
  });

  it("refusent tout autre rattachement qu'un seul parent", () => {
    for (const parent of [{}, { versement: null }, { versement: versement(), contrepartie }]) {
      expect(joindre(parent)).toEqual([]);
      expect(retirer(parent)).toEqual([]);
    }
  });
});

describe("référence à un document de la bibliothèque", () => {
  const document = (surcharges: Partial<DocumentDroits> = {}): DocumentDroits => ({
    commission: null,
    auteurId: "auteur",
    statut: "VALIDE",
    visibilite: "COMITE",
    supprimeLe: null,
    acces: [],
    ...surcharges,
  });

  it("vise tout document que le compte habilité voit", () => {
    const citer = (d: DocumentDroits) => autorises((c) => droits.peutReferencerDocument(c, d));
    expect(citer(document())).toEqual(HABILITES);
    expect(citer(document({ visibilite: "RESTREINT" }))).toEqual(["admin"]);
    expect(
      citer(
        document({
          visibilite: "RESTREINT",
          acces: [{ compteId: "habilite" }, { compteId: "simple" }],
        }),
      ),
    ).toEqual(HABILITES);
    expect(citer(document({ supprimeLe: new Date() }))).toEqual([]);
  });
});

describe("clés communes", () => {
  it("rapproche deux écritures d'une même raison sociale", () => {
    expect(cleEntreprise("  SOCIÉTÉ  Fictive n°1 ")).toBe(cleEntreprise("Societe fictive, n° 1"));
    expect(cleEntreprise("Société Fictive 1")).not.toBe(cleEntreprise("Société Fictive 2"));
    expect(cleEntreprise(" -- ")).toBe("");
  });

  it("distingue deux dates de relance et les étapes à motif", () => {
    expect(cleRelance("abc", "2027-03-10")).toBe("RELANCE_SPONSOR:abc:2027-03-10");
    expect(motifObligatoire("SANS_SUITE")).toBe(true);
    expect(motifObligatoire("CONFIRME")).toBe(false);
  });
});

describe("enveloppe des actions", () => {
  beforeEach(viderSponsors);

  const DROITS = {
    ok: false,
    erreurs: {
      _global: ["Vous n’avez pas les droits nécessaires pour effectuer cette opération."],
    },
  };

  it("refuse un compte non habilité avant la validation, sans appeler le service", async () => {
    const service = vi.fn(async () => ({}));
    await expect(avecToutProfil(service)).resolves.toMatchObject({ ok: false });
    await seConnecter(await sansCommission());
    await expect(avecProfilSponsoring(service)).resolves.toEqual(DROITS);
    await expect(lectureSponsoring(identifiantSchema, "", service)).resolves.toEqual(DROITS);
    expect(service).not.toHaveBeenCalled();
    await expect(avecToutProfil(service)).resolves.toEqual({ ok: true });
  });

  it("fournit l'habilitation relue en base", async () => {
    const id = async (p: ProfilSponsoring) => ({ id: p.id, habilite: p.sponsoring });
    for (const [compte, habilite] of [
      [await habiliteSponsoring(), true],
      [await administrateur(), false],
    ] as const) {
      await seConnecter(compte);
      expect((await profilDe(compte)).sponsoring).toBe(habilite);
      await expect(avecProfilSponsoring(id)).resolves.toEqual({ ok: true, id: compte.id, habilite });
    }
  });
});
