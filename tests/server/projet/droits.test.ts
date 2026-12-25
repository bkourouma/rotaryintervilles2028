import {
  activite,
  administrateur,
  commentaire,
  compteRendu,
  depense,
  ligneBudget,
  membre,
  pieceJointe,
  profil,
  profilDe,
  responsable,
  tresorier,
  viderProjet,
} from "./helpers";

import { beforeEach, describe, expect, it } from "vitest";

import { poles } from "@/content/comite";
import { db } from "@/server/db";
import { AccesRefuseError } from "@/server/erreurs";
import { ErreurMetier } from "@/server/inscriptions/executer";
import * as droits from "@/server/projet/droits";
import type {
  ActiviteDroits,
  CommentaireDroits,
  CompteRenduDroits,
  DepenseDroits,
  Profil,
} from "@/server/projet/droits";
import {
  COMMISSIONS,
  commissionsDuPole,
  estCommission,
  IDS_COMMISSION,
  nomCommission,
  POLES,
  trouverCommission,
} from "@/server/projet/referentiel";

const ici = "transport";
const ailleurs = "protocole";

// Un compte par titre. Tous les objets ci-dessous appartiennent à la commission `ici`.
const COMPTES = {
  admin: profil({ id: "admin", role: "ADMINISTRATEUR" }),
  tresorier: profil({ id: "tresorier", tresorerie: true }),
  responsable: profil({
    id: "responsable",
    appartenances: [{ commission: ici, role: "RESPONSABLE" }],
  }),
  /** Membre, responsable de l'activité d'essai. */
  charge: profil({ id: "charge", appartenances: [{ commission: ici, role: "MEMBRE" }] }),
  /** Membre, participant à l'activité d'essai. */
  participant: profil({
    id: "participant",
    appartenances: [{ commission: ici, role: "MEMBRE" }],
  }),
  membre: profil({ id: "membre", appartenances: [{ commission: ici, role: "MEMBRE" }] }),
  /** Responsable d'une autre commission et membre de la commission Finances. */
  autre: profil({
    id: "autre",
    appartenances: [
      { commission: ailleurs, role: "RESPONSABLE" },
      { commission: "finances", role: "RESPONSABLE" },
    ],
  }),
  /** Participant à l'activité, mais sorti de la commission. */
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
const COMMISSION: Nom[] = ["admin", "responsable", "charge", "participant", "membre"];
const GESTION: Nom[] = ["admin", "responsable"];
const EQUIPE: Nom[] = [...GESTION, "charge", "participant"];
const BUDGET: Nom[] = ["admin", "tresorier"];
const ADMIN: Nom[] = ["admin"];
const PERSONNE: Nom[] = [];

const act = (surcharges: Partial<ActiviteDroits> = {}): ActiviteDroits => ({
  commission: ici,
  statut: "EN_COURS",
  responsableId: "charge",
  participants: [{ compteId: "participant" }, { compteId: "sorti" }, { compteId: "inactif" }],
  ...surcharges,
});
const com = (auteurId: string, supprimeLe: Date | null = null): CommentaireDroits => ({
  auteurId,
  supprimeLe,
  activite: { commission: ici },
});
const cr = (surcharges: Partial<CompteRenduDroits> = {}): CompteRenduDroits => ({
  commission: ici,
  statut: "BROUILLON",
  ...surcharges,
});
const VALIDE = { statut: "VALIDE" } as const;
const PLENIERE = { commission: null } as const;
const dep = (surcharges: Partial<DepenseDroits> = {}): DepenseDroits => ({
  statut: "ENGAGEE",
  saisieParId: "quelqu-un",
  modifieeParId: null,
  valideeParId: null,
  montantFcfa: 100,
  annuleeLe: null,
  approbations: [],
  ligne: { commission: ici },
  ...surcharges,
});
const VALIDEE = { valideeParId: "valideur" };
const ANNULEE = { annuleeLe: new Date() };
const approuvee = (annuleeLe: Date | null = null, approbateurId = "quelqu-un") => ({
  approbateurId,
  annuleeLe,
});
const piece = (parent: droits.ParentPieceDroits, auteurId = "quelqu-un") => ({
  auteurId,
  supprimeeLe: null,
  ...parent,
});

type Cas = [cas: string, regle: (p: Profil) => boolean, permis: Nom[]];

/** Pour chaque cas, la liste EXACTE des comptes admis : tous les autres sont refusés. */
const REGLES: Record<string, Cas[]> = {
  peutVoirActivite: [["sa commission", (p) => droits.peutVoirActivite(p, act()), COMMISSION]],
  peutCreerActivite: [
    ["sa commission", (p) => droits.peutCreerActivite(p, ici), GESTION],
    ["une autre", (p) => droits.peutCreerActivite(p, ailleurs), ["admin", "autre"]],
  ],
  peutModifierActivite: [["ouverte", (p) => droits.peutModifierActivite(p, act()), GESTION]],
  peutDeplacerActivite: [
    ["vers une autre", (p) => droits.peutDeplacerActivite(p, act(), ailleurs), ADMIN],
    [
      "un responsable des deux commissions",
      (p) =>
        droits.peutDeplacerActivite(
          {
            ...p,
            appartenances: [...p.appartenances, { commission: ailleurs, role: "RESPONSABLE" }],
          },
          act(),
          ailleurs,
        ),
      GESTION,
    ],
  ],
  peutRattacherJalon: [
    [
      "transversal",
      (p) => droits.peutRattacherJalon(p, act(), { commission: null }),
      GESTION,
    ],
    ["même commission", (p) => droits.peutRattacherJalon(p, act(), { commission: ici }), GESTION],
    [
      "autre commission",
      (p) => droits.peutRattacherJalon(p, act(), { commission: ailleurs }),
      PERSONNE,
    ],
  ],
  peutChangerStatutActivite: [
    ["bloquer", (p) => droits.peutChangerStatutActivite(p, act(), "BLOQUEE"), EQUIPE],
    ["terminer", (p) => droits.peutChangerStatutActivite(p, act(), "TERMINEE"), GESTION],
    ["annuler", (p) => droits.peutChangerStatutActivite(p, act(), "ANNULEE"), GESTION],
    [
      "sortir de TERMINEE",
      (p) => droits.peutChangerStatutActivite(p, act({ statut: "TERMINEE" }), "EN_COURS"),
      GESTION,
    ],
    [
      "sortir de ANNULEE",
      (p) => droits.peutChangerStatutActivite(p, act({ statut: "ANNULEE" }), "A_FAIRE"),
      GESTION,
    ],
  ],
  peutModifierAvancement: [
    ["ouverte", (p) => droits.peutModifierAvancement(p, act()), EQUIPE],
    ["close", (p) => droits.peutModifierAvancement(p, act({ statut: "TERMINEE" })), GESTION],
  ],
  peutCocherSousTache: [
    ["ouverte", (p) => droits.peutCocherSousTache(p, act()), EQUIPE],
    ["close", (p) => droits.peutCocherSousTache(p, act({ statut: "ANNULEE" })), GESTION],
  ],
  peutGererSousTaches: [["ouverte", (p) => droits.peutGererSousTaches(p, act()), GESTION]],
  peutEtreAffecte: [["sa commission", (p) => droits.peutEtreAffecte(p, ici), COMMISSION]],
  peutExporterActivites: [["export", droits.peutExporterActivites, ACTIFS]],

  peutVoirJalon: [["tout jalon", droits.peutVoirJalon, ACTIFS]],
  peutGererJalon: [
    ["sa commission", (p) => droits.peutGererJalon(p, { commission: ici }), GESTION],
    ["transversal", (p) => droits.peutGererJalon(p, { commission: null }), ADMIN],
  ],
  peutInitialiserJalons: [["feuille de route", droits.peutInitialiserJalons, ADMIN]],

  peutVoirCommentaire: [
    ["présent", (p) => droits.peutVoirCommentaire(p, com("membre")), COMMISSION],
    ["supprimé", (p) => droits.peutVoirCommentaire(p, com("membre", new Date())), PERSONNE],
  ],
  peutCommenter: [["sa commission", (p) => droits.peutCommenter(p, act()), COMMISSION]],
  peutModifierCommentaire: [
    ["d'un membre", (p) => droits.peutModifierCommentaire(p, com("membre")), ["admin", "membre"]],
    ["d'un compte sorti", (p) => droits.peutModifierCommentaire(p, com("sorti")), ADMIN],
    [
      "supprimé",
      (p) => droits.peutModifierCommentaire(p, com("membre", new Date())),
      PERSONNE,
    ],
  ],
  peutSupprimerCommentaire: [
    ["d'un membre", (p) => droits.peutSupprimerCommentaire(p, com("membre")), ["admin", "membre"]],
    ["d'un compte sorti", (p) => droits.peutSupprimerCommentaire(p, com("sorti")), ADMIN],
  ],
  peutEtreMentionne: [["sa commission", (p) => droits.peutEtreMentionne(p, act()), COMMISSION]],

  peutVoirCompteRendu: [
    ["commission, brouillon", (p) => droits.peutVoirCompteRendu(p, cr()), COMMISSION],
    ["commission, validé", (p) => droits.peutVoirCompteRendu(p, cr(VALIDE)), COMMISSION],
    ["plénière, brouillon", (p) => droits.peutVoirCompteRendu(p, cr(PLENIERE)), ADMIN],
    [
      "plénière, validée",
      (p) => droits.peutVoirCompteRendu(p, cr({ ...PLENIERE, ...VALIDE })),
      ACTIFS,
    ],
  ],
  peutCreerCompteRendu: [
    ["commission", (p) => droits.peutCreerCompteRendu(p, cr()), GESTION],
    ["plénière", (p) => droits.peutCreerCompteRendu(p, PLENIERE), ADMIN],
  ],
  peutModifierCompteRendu: [
    ["brouillon", (p) => droits.peutModifierCompteRendu(p, cr()), GESTION],
    ["plénière", (p) => droits.peutModifierCompteRendu(p, cr(PLENIERE)), ADMIN],
    ["validé", (p) => droits.peutModifierCompteRendu(p, cr(VALIDE)), PERSONNE],
  ],
  peutValiderCompteRendu: [
    ["brouillon", (p) => droits.peutValiderCompteRendu(p, cr()), GESTION],
    ["plénière", (p) => droits.peutValiderCompteRendu(p, cr(PLENIERE)), ADMIN],
    ["déjà validé", (p) => droits.peutValiderCompteRendu(p, cr(VALIDE)), PERSONNE],
  ],
  peutRouvrirCompteRendu: [
    ["validé", (p) => droits.peutRouvrirCompteRendu(p, cr(VALIDE)), ADMIN],
    ["brouillon", (p) => droits.peutRouvrirCompteRendu(p, cr()), PERSONNE],
  ],
  peutSupprimerCompteRendu: [
    ["brouillon", (p) => droits.peutSupprimerCompteRendu(p, cr()), ADMIN],
    ["validé", (p) => droits.peutSupprimerCompteRendu(p, cr(VALIDE)), PERSONNE],
  ],
  peutConvertirAction: [
    ["même commission", (p) => droits.peutConvertirAction(p, cr(VALIDE), ici), GESTION],
    ["vers une autre", (p) => droits.peutConvertirAction(p, cr(VALIDE), ailleurs), ADMIN],
    [
      "plénière",
      (p) => droits.peutConvertirAction(p, cr({ ...PLENIERE, ...VALIDE }), ici),
      ADMIN,
    ],
    ["brouillon", (p) => droits.peutConvertirAction(p, cr(), ici), PERSONNE],
  ],

  peutVoirBudgetGlobal: [["global", droits.peutVoirBudgetGlobal, ACTIFS]],
  peutVoirBudgetCommission: [
    ["toute commission", (p) => droits.peutVoirBudgetCommission(p, ici), ACTIFS],
  ],
  peutGererLigneBudget: [["sa commission", (p) => droits.peutGererLigneBudget(p, ici), BUDGET]],
  peutImporterBudget: [["import", droits.peutImporterBudget, BUDGET]],
  peutExporterBudget: [["export", droits.peutExporterBudget, ACTIFS]],
  peutVoirDepense: [
    ["toute commission", (p) => droits.peutVoirDepense(p, dep()), ACTIFS],
  ],
  peutSaisirDepense: [
    ["sa commission", (p) => droits.peutSaisirDepense(p, ici), [...BUDGET, "responsable"]],
    ["une autre", (p) => droits.peutSaisirDepense(p, ailleurs), [...BUDGET, "autre"]],
  ],
  peutModifierDepense: [
    ["d'un autre", (p) => droits.peutModifierDepense(p, dep()), BUDGET],
    [
      "du responsable",
      (p) => droits.peutModifierDepense(p, dep({ saisieParId: "responsable" })),
      [...BUDGET, "responsable"],
    ],
    [
      "d'un auteur redevenu simple membre",
      (p) => droits.peutModifierDepense(p, dep({ saisieParId: "membre" })),
      BUDGET,
    ],
    [
      "validée",
      (p) => droits.peutModifierDepense(p, dep({ saisieParId: "responsable", ...VALIDEE })),
      PERSONNE,
    ],
    ["annulée", (p) => droits.peutModifierDepense(p, dep(ANNULEE)), PERSONNE],
  ],
  peutSupprimerDepense: [
    [
      "du responsable",
      (p) => droits.peutSupprimerDepense(p, dep({ saisieParId: "responsable" })),
      [...BUDGET, "responsable"],
    ],
    ["validée", (p) => droits.peutSupprimerDepense(p, dep(VALIDEE)), PERSONNE],
    [
      "avec une approbation, même annulée",
      (p) => droits.peutSupprimerDepense(p, dep({ approbations: [approuvee(new Date())] })),
      PERSONNE,
    ],
    ["annulée", (p) => droits.peutSupprimerDepense(p, dep(ANNULEE)), PERSONNE],
  ],
  peutValiderDepense: [
    ["d'un autre", (p) => droits.peutValiderDepense(p, dep(), null), BUDGET],
    [
      "saisie par l'administrateur",
      (p) => droits.peutValiderDepense(p, dep({ saisieParId: "admin" }), null),
      ["tresorier"],
    ],
    [
      "saisie par la trésorerie",
      (p) => droits.peutValiderDepense(p, dep({ saisieParId: "tresorier" }), null),
      ADMIN,
    ],
    [
      "modifiée par l'administrateur",
      (p) => droits.peutValiderDepense(p, dep({ modifieeParId: "admin" }), null),
      ["tresorier"],
    ],
    ["déjà validée", (p) => droits.peutValiderDepense(p, dep(VALIDEE), null), PERSONNE],
    [
      "seconde approbation au-delà du seuil",
      (p) => droits.peutValiderDepense(p, dep({ approbations: [approuvee()] }), 99),
      ADMIN,
    ],
    [
      "au seuil, déjà approuvée avant qu'il soit relevé",
      (p) => droits.peutValiderDepense(p, dep({ approbations: [approuvee()] }), 100),
      BUDGET,
    ],
    [
      "déjà approuvée par l'administrateur",
      (p) => droits.peutValiderDepense(p, dep({ approbations: [approuvee(null, "admin")] }), 99),
      [],
    ],
    ["annulée", (p) => droits.peutValiderDepense(p, dep(ANNULEE), null), PERSONNE],
  ],
  peutPayerDepense: [
    ["validée", (p) => droits.peutPayerDepense(p, dep(VALIDEE)), BUDGET],
    ["non validée", (p) => droits.peutPayerDepense(p, dep()), PERSONNE],
    [
      "déjà payée",
      (p) => droits.peutPayerDepense(p, dep({ ...VALIDEE, statut: "PAYEE" })),
      PERSONNE,
    ],
    [
      "validée puis annulée",
      (p) => droits.peutPayerDepense(p, dep({ ...VALIDEE, ...ANNULEE })),
      PERSONNE,
    ],
  ],

  peutAnnulerDepense: [
    ["engagée", (p) => droits.peutAnnulerDepense(p, dep()), ADMIN],
    ["la sienne", (p) => droits.peutAnnulerDepense(p, dep({ saisieParId: "admin" })), ADMIN],
    ["validée", (p) => droits.peutAnnulerDepense(p, dep(VALIDEE)), ADMIN],
    [
      "payée",
      (p) => droits.peutAnnulerDepense(p, dep({ ...VALIDEE, statut: "PAYEE" })),
      ADMIN,
    ],
    ["déjà annulée", (p) => droits.peutAnnulerDepense(p, dep(ANNULEE)), PERSONNE],
  ],

  peutVoirPieceJointe: [
    ["activité", (p) => droits.peutVoirPieceJointe(p, piece({ activite: act() })), COMMISSION],
    [
      "plénière validée",
      (p) =>
        droits.peutVoirPieceJointe(p, piece({ compteRendu: cr({ ...PLENIERE, ...VALIDE }) })),
      ACTIFS,
    ],
    // Plus strict que la dépense elle-même, que tout compte voit.
    [
      "justificatif de dépense",
      (p) => droits.peutVoirPieceJointe(p, piece({ depense: dep() })),
      [...BUDGET, "responsable"],
    ],
    [
      "justificatif déposé par un compte sorti",
      (p) => droits.peutVoirPieceJointe(p, piece({ depense: dep() }, "sorti")),
      [...BUDGET, "responsable", "sorti"],
    ],
    [
      "supprimée",
      (p) =>
        droits.peutVoirPieceJointe(p, { ...piece({ activite: act() }), supprimeeLe: new Date() }),
      PERSONNE,
    ],
    ["sans parent", (p) => droits.peutVoirPieceJointe(p, piece({})), PERSONNE],
    [
      "deux parents",
      (p) => droits.peutVoirPieceJointe(p, piece({ activite: act(), depense: dep() })),
      PERSONNE,
    ],
    [
      "justificatif d'une dépense annulée",
      (p) => droits.peutVoirPieceJointe(p, piece({ depense: dep(ANNULEE) })),
      [...BUDGET, "responsable"],
    ],
  ],
  peutJoindrePiece: [
    ["activité", (p) => droits.peutJoindrePiece(p, { activite: act() }), EQUIPE],
    ["compte rendu", (p) => droits.peutJoindrePiece(p, { compteRendu: cr() }), GESTION],
    [
      "compte rendu validé",
      (p) => droits.peutJoindrePiece(p, { compteRendu: cr(VALIDE) }),
      PERSONNE,
    ],
    [
      "dépense du responsable",
      (p) => droits.peutJoindrePiece(p, { depense: dep({ saisieParId: "responsable" }) }),
      [...BUDGET, "responsable"],
    ],
    ["dépense validée", (p) => droits.peutJoindrePiece(p, { depense: dep(VALIDEE) }), PERSONNE],
    ["sans parent", (p) => droits.peutJoindrePiece(p, {}), PERSONNE],
    ["dépense annulée", (p) => droits.peutJoindrePiece(p, { depense: dep(ANNULEE) }), PERSONNE],
  ],
  peutSupprimerPieceJointe: [
    [
      "activité, déposée par le participant",
      (p) => droits.peutSupprimerPieceJointe(p, piece({ activite: act() }, "participant")),
      [...GESTION, "participant"],
    ],
    [
      "activité, déposée par un compte sorti",
      (p) => droits.peutSupprimerPieceJointe(p, piece({ activite: act() }, "sorti")),
      GESTION,
    ],
    [
      "compte rendu",
      (p) => droits.peutSupprimerPieceJointe(p, piece({ compteRendu: cr() })),
      GESTION,
    ],
    [
      "dépense validée",
      (p) => droits.peutSupprimerPieceJointe(p, piece({ depense: dep(VALIDEE) })),
      PERSONNE,
    ],
    [
      "dépense annulée",
      (p) => droits.peutSupprimerPieceJointe(p, piece({ depense: dep(ANNULEE) })),
      PERSONNE,
    ],
  ],

  peutVoirTableauDeBord: [["avancement", droits.peutVoirTableauDeBord, ACTIFS]],
  peutVoirMembresCommission: [
    ["sa commission", (p) => droits.peutVoirMembresCommission(p, ici), COMMISSION],
  ],
  peutGererAppartenances: [["toutes", droits.peutGererAppartenances, ADMIN]],
  peutGererTresorerie: [["habilitation", droits.peutGererTresorerie, ADMIN]],
  peutVoirSeuilApprobation: [["lecture", droits.peutVoirSeuilApprobation, ACTIFS]],
  peutReglerSeuilApprobation: [["réglage", droits.peutReglerSeuilApprobation, ADMIN]],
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
});

describe("portées des listes", () => {
  it("limite les activités aux commissions du compte", () => {
    expect(droits.commissionsVisibles(COMPTES.admin)).toEqual(IDS_COMMISSION);
    expect(droits.commissionsVisibles(COMPTES.membre)).toEqual([ici]);
    expect(droits.commissionsVisibles(COMPTES.tresorier)).toEqual([]);
    expect(droits.commissionsVisibles(COMPTES.inactif)).toEqual([]);
  });

  it("montre le budget de toutes les commissions à tout compte actif, et à lui seul", () => {
    expect(droits.commissionsBudgetVisibles(COMPTES.sorti)).toEqual(IDS_COMMISSION);
    expect(droits.commissionsBudgetVisibles(COMPTES.inactif)).toEqual([]);
  });

  it("ne laisse pas la commission Finances modifier le budget d'une autre", () => {
    const compte = profil({ appartenances: [{ commission: "finances", role: "RESPONSABLE" }] });
    expect(droits.peutGererLigneBudget(compte, ici)).toBe(false);
    expect(droits.peutGererLigneBudget(compte, "finances")).toBe(false);
    expect(droits.peutImporterBudget(compte)).toBe(false);
    expect(droits.peutSaisirDepense(compte, ici)).toBe(false);
    expect(droits.peutValiderDepense(compte, dep(), null)).toBe(false);
  });
});

describe("refus", () => {
  it("lève une erreur typée", () => {
    expect(() => droits.exiger(true)).not.toThrow();
    expect(() => droits.exiger(false)).toThrow(new AccesRefuseError(droits.DROITS_INSUFFISANTS));
  });

  it("ne distingue pas un objet invisible d'un objet absent", () => {
    const voir = (visible: boolean) => () => visible;
    expect(droits.exigerVisible("x", voir(true), "Introuvable.")).toBe("x");
    for (const appel of [
      () => droits.exigerVisible(null, voir(true), "Introuvable."),
      () => droits.exigerVisible("x", voir(false), "Introuvable."),
    ]) {
      expect(appel).toThrow(new ErreurMetier("Introuvable."));
    }
  });
});

describe("avec des objets relus en base", () => {
  beforeEach(viderProjet);

  it("lit les droits d'une activité, d'un commentaire et d'une pièce jointe", async () => {
    const [chef, participant, simple] = [
      await responsable(ici),
      await membre(ici),
      await membre(ici),
    ];
    const { id } = await activite({ auteurId: chef.id, participants: [participant.id] });
    await commentaire({ activiteId: id, auteurId: simple.id });
    await pieceJointe({ activiteId: id, auteurId: participant.id });

    const lue = await db.activite.findUniqueOrThrow({
      where: { id },
      select: droits.CHAMPS_DROITS_ACTIVITE,
    });
    expect(droits.peutModifierAvancement(await profilDe(participant), lue)).toBe(true);
    expect(droits.peutModifierAvancement(await profilDe(simple), lue)).toBe(false);

    const ecrit = await db.commentaireActivite.findFirstOrThrow({
      select: droits.CHAMPS_DROITS_COMMENTAIRE,
    });
    expect(droits.peutModifierCommentaire(await profilDe(simple), ecrit)).toBe(true);
    expect(droits.peutModifierCommentaire(await profilDe(chef), ecrit)).toBe(false);

    const jointe = await db.pieceJointe.findFirstOrThrow({ select: droits.CHAMPS_DROITS_PIECE });
    expect(droits.peutVoirPieceJointe(await profilDe(simple), jointe)).toBe(true);
    expect(droits.peutSupprimerPieceJointe(await profilDe(simple), jointe)).toBe(false);
    expect(droits.peutSupprimerPieceJointe(await profilDe(participant), jointe)).toBe(true);
  });

  it("empêche l'administrateur de valider la dépense qu'il a saisie", async () => {
    const [admin, caisse] = [await administrateur(), await tresorier()];
    const ligne = await ligneBudget({ auteurId: admin.id });
    await depense({ ligneId: ligne.id, saisieParId: admin.id });
    const lue = await db.depense.findFirstOrThrow({ select: droits.CHAMPS_DROITS_DEPENSE });
    expect(droits.peutValiderDepense(await profilDe(admin), lue, null)).toBe(false);
    expect(droits.peutValiderDepense(await profilDe(caisse), lue, null)).toBe(true);
  });

  it("filtre les comptes rendus comme la règle", async () => {
    const admin = await administrateur();
    for (const commission of [null, ici, ailleurs]) {
      for (const statut of ["BROUILLON", "VALIDE"] as const) {
        await compteRendu({ auteurId: admin.id, commission, statut });
      }
    }
    const tous = await db.compteRendu.findMany();
    const attendus: Record<string, number> = { admin: 6, membre: 3, sorti: 1, inactif: 0 };
    for (const [nom, nombre] of Object.entries(attendus)) {
      const compte = COMPTES[nom as Nom];
      const filtres = await db.compteRendu.findMany({
        where: droits.filtreComptesRendusVisibles(compte),
      });
      expect(filtres, nom).toHaveLength(nombre);
      expect(filtres.map(({ id }) => id).sort()).toEqual(
        tous
          .filter((element) => droits.peutVoirCompteRendu(compte, element))
          .map(({ id }) => id)
          .sort(),
      );
    }
  });
});

describe("référentiel", () => {
  it("reprend les pôles et commissions publiés, dans le même ordre", () => {
    expect(
      POLES.map(({ id, nom }) => ({
        nom,
        commissions: COMMISSIONS.filter(({ pole }) => pole === id).map((c) => c.nom),
      })),
    ).toEqual(
      poles.map(({ nom, commissions }) => ({ nom, commissions: commissions.map((c) => c.nom) })),
    );
    expect(COMMISSIONS).toHaveLength(13);
  });

  // Enregistrés en base : ce test doit échouer si l'un d'eux change.
  it("garde ses identifiants", () => {
    expect(IDS_COMMISSION).toEqual([
      "gouvernance-conformite",
      "administration-secretariat",
      "finances",
      "sponsoring-partenariats",
      "communication-marketing",
      "action-interet-public",
      "scientifique",
      "protocole",
      "logistique-technique",
      "transport",
      "accueil-hebergement",
      "gala-restauration",
      "tourisme-decouverte",
    ]);
    expect(POLES.map(({ id }) => id)).toEqual([
      "strategie-mobilisation-gouvernance",
      "contenu-impact-protocole",
      "logistique-exploitation-securite",
      "hospitalite-rayonnement",
    ]);
  });

  it("retrouve une commission par identifiant ou par nom", () => {
    for (const { id, nom } of COMMISSIONS) {
      expect(trouverCommission(id)).toBe(id);
      expect(trouverCommission(` ${nom.toUpperCase()} `)).toBe(id);
      expect(nomCommission(id)).toBe(nom);
      expect(estCommission(id)).toBe(true);
    }
    expect(trouverCommission("Action d'interet public")).toBe("action-interet-public");
    expect(trouverCommission("Gala et restauration")).toBe("gala-restauration");
    expect(trouverCommission("Inconnue")).toBeNull();
    expect(estCommission("inconnue")).toBe(false);
    expect(commissionsDuPole("logistique-exploitation-securite")).toEqual([
      "logistique-technique",
      "transport",
    ]);
  });
});
