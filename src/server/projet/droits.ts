// LE module des droits de la gestion de projet : aucune autre règle d'accès ailleurs.
//
// - `REGLAGES` et `REGLAGES_GENERAUX` disent QUI peut faire quoi : c'est la seule chose à
//   modifier pour ouvrir ou restreindre une opération.
// - Les fonctions ajoutent les conditions qui tiennent à l'ÉTAT de l'objet (compte rendu
//   validé, dépense validée, activité close…). Une fonction par règle.
//
// Fonctions pures : ni base ni session, donc utilisables par l'interface pour masquer un
// bouton. Le serveur vérifie toujours, avec un profil et un objet relus en base.
// Un compte désactivé n'a aucun droit.
import { AccesRefuseError } from "@/server/erreurs";
import { ErreurMetier } from "@/server/inscriptions/executer";
import type { RoleComite } from "@/server/validation/constantes";

import {
  estClos,
  STATUTS_COMPTE_RENDU,
  type RoleCommission,
  type StatutActivite,
  type StatutCompteRendu,
  type StatutDepense,
} from "./constantes";
import { IDS_COMMISSION, type CommissionId } from "./referentiel";

/** Compte vu par les règles. Se charge avec `profil.ts`. */
export interface Profil {
  id: string;
  nom: string;
  role: RoleComite;
  actif: boolean;
  /** Habilitation « trésorerie ». Appartenir à la commission Finances ne la donne pas. */
  tresorerie: boolean;
  appartenances: { commission: string; role: RoleCommission }[];
}

// --- Réglages ---

/**
 * À quel titre un compte agit sur un objet :
 * - TOUT_COMPTE : tout compte actif ;
 * - ADMINISTRATEUR : rôle du compte ;
 * - TRESORERIE : habilitation du compte ;
 * - RESPONSABLE : responsable de la commission de l'objet ;
 * - MEMBRE : appartient à la commission de l'objet, responsable compris ;
 * - AFFECTE : MEMBRE qui est aussi responsable de l'activité ou l'un de ses participants ;
 * - AUTEUR : a écrit, déposé ou saisi l'objet.
 *
 * Un objet sans commission (jalon transversal, réunion plénière) n'a ni RESPONSABLE ni
 * MEMBRE : seuls les autres titres y donnent accès. AFFECTE ne vaut que pour une activité
 * et ses pièces jointes ; AUTEUR, que pour un commentaire, une dépense ou une pièce jointe.
 */
type TitreDuCompte = "TOUT_COMPTE" | "ADMINISTRATEUR" | "TRESORERIE";
type Titre = TitreDuCompte | "RESPONSABLE" | "MEMBRE" | "AFFECTE" | "AUTEUR";

/** Opérations sur un objet. */
export const REGLAGES = {
  // Activités
  voirActivite: ["ADMINISTRATEUR", "MEMBRE"],
  creerActivite: ["ADMINISTRATEUR", "RESPONSABLE"],
  /** Tous les champs, attribution comprise. */
  modifierActivite: ["ADMINISTRATEUR", "RESPONSABLE"],
  /** Statut (hors clôture) et avancement. */
  avancerActivite: ["ADMINISTRATEUR", "RESPONSABLE", "AFFECTE"],
  /** Passer à TERMINEE ou ANNULEE, ou en sortir. */
  cloreActivite: ["ADMINISTRATEUR", "RESPONSABLE"],
  cocherSousTache: ["ADMINISTRATEUR", "RESPONSABLE", "AFFECTE"],
  /** Ajouter, renommer, ordonner, supprimer des sous-tâches. */
  gererSousTaches: ["ADMINISTRATEUR", "RESPONSABLE"],
  /** Qui peut être responsable ou participant d'une activité. */
  etreAffecte: ["ADMINISTRATEUR", "MEMBRE"],

  // Jalons
  gererJalon: ["ADMINISTRATEUR", "RESPONSABLE"],

  // Commentaires (sur une activité que le compte voit)
  commenter: ["ADMINISTRATEUR", "MEMBRE"],
  modifierCommentaire: ["ADMINISTRATEUR", "AUTEUR"],
  supprimerCommentaire: ["ADMINISTRATEUR", "AUTEUR"],

  // Comptes rendus
  voirCompteRendu: ["ADMINISTRATEUR", "MEMBRE"],
  /** Créer, modifier, valider. */
  gererCompteRendu: ["ADMINISTRATEUR", "RESPONSABLE"],
  rouvrirCompteRendu: ["ADMINISTRATEUR"],
  supprimerCompteRendu: ["ADMINISTRATEUR"],

  // Pièces jointes d'une activité (celles d'un compte rendu ou d'une dépense suivent
  // les droits de leur parent)
  joindreAActivite: ["ADMINISTRATEUR", "RESPONSABLE", "AFFECTE"],
  supprimerPieceActivite: ["ADMINISTRATEUR", "RESPONSABLE", "AUTEUR"],

  // Budget. Décision du client : tout compte actif voit et exporte tous les montants ;
  // les modifier reste réservé.
  voirBudgetCommission: ["TOUT_COMPTE"],
  /** Fichiers justificatifs d'une dépense ; AUTEUR : celui qui a déposé le fichier. */
  voirJustificatif: ["ADMINISTRATEUR", "TRESORERIE", "RESPONSABLE", "AUTEUR"],
  /** Créer, modifier, supprimer une ligne. */
  gererLigneBudget: ["ADMINISTRATEUR", "TRESORERIE"],
  saisirDepense: ["ADMINISTRATEUR", "TRESORERIE", "RESPONSABLE"],
  modifierDepense: ["ADMINISTRATEUR", "TRESORERIE", "AUTEUR"],
  /**
   * Approuver une dépense. Jamais celui qui l'a saisie ou modifiée, ni deux fois le même
   * compte, quels que soient ces réglages.
   */
  validerDepense: ["ADMINISTRATEUR", "TRESORERIE"],
  /** Seconde approbation, exigée au-delà du seuil. */
  secondeApprobationDepense: ["ADMINISTRATEUR"],
  payerDepense: ["ADMINISTRATEUR", "TRESORERIE"],
  /** Annuler une dépense, quel que soit son état. Définitif. */
  annulerDepense: ["ADMINISTRATEUR"],

  voirMembresCommission: ["ADMINISTRATEUR", "MEMBRE"],
} as const satisfies Record<string, readonly Titre[]>;

/** Opérations sans objet, ou qui portent sur toutes les commissions à la fois. */
export const REGLAGES_GENERAUX = {
  voirJalon: ["TOUT_COMPTE"],
  initialiserJalons: ["ADMINISTRATEUR"],
  voirTableauDeBord: ["TOUT_COMPTE"],
  exporterActivites: ["TOUT_COMPTE"],
  voirPleniereValidee: ["TOUT_COMPTE"],
  voirBudgetGlobal: ["TOUT_COMPTE"],
  importerBudget: ["ADMINISTRATEUR", "TRESORERIE"],
  exporterBudget: ["TOUT_COMPTE"],
  gererAppartenances: ["ADMINISTRATEUR"],
  gererTresorerie: ["ADMINISTRATEUR"],
  voirSeuilApprobation: ["TOUT_COMPTE"],
  reglerSeuilApprobation: ["ADMINISTRATEUR"],
} as const satisfies Record<string, readonly TitreDuCompte[]>;

interface Contexte {
  /** `null` : l'objet n'appartient à aucune commission. */
  commission: string | null;
  auteurId?: string | null;
  affectes?: readonly (string | null)[];
}

function possede(profil: Profil, titre: Titre, contexte: Contexte): boolean {
  const { commission, auteurId, affectes = [] } = contexte;
  const appartenance = commission
    ? profil.appartenances.find((a) => a.commission === commission)
    : undefined;
  switch (titre) {
    case "TOUT_COMPTE":
      return true;
    case "ADMINISTRATEUR":
      return profil.role === "ADMINISTRATEUR";
    case "TRESORERIE":
      return profil.tresorerie;
    case "RESPONSABLE":
      return appartenance?.role === "RESPONSABLE";
    case "MEMBRE":
      return appartenance !== undefined;
    case "AFFECTE":
      return appartenance !== undefined && affectes.includes(profil.id);
    case "AUTEUR":
      return auteurId === profil.id;
  }
}

function permis(
  profil: Profil,
  operation: keyof typeof REGLAGES,
  contexte: Contexte,
): boolean {
  return profil.actif && REGLAGES[operation].some((titre) => possede(profil, titre, contexte));
}

function permisEnGeneral(profil: Profil, operation: keyof typeof REGLAGES_GENERAUX): boolean {
  return (
    profil.actif &&
    REGLAGES_GENERAUX[operation].some((titre) => possede(profil, titre, { commission: null }))
  );
}

// --- Refus ---

export const DROITS_INSUFFISANTS =
  "Vous n'avez pas les droits nécessaires pour effectuer cette opération.";

/** Lève `AccesRefuseError` si la règle a refusé : `exiger(peutCreerActivite(profil, c))`. */
export function exiger(
  autorise: boolean,
  message = DROITS_INSUFFISANTS,
): asserts autorise {
  if (!autorise) throw new AccesRefuseError(message);
}

/**
 * Renvoie l'objet s'il existe ET si le compte peut le voir. Sinon même erreur dans les
 * deux cas (« … introuvable. ») : elle ne révèle pas qu'un objet existe.
 */
export function exigerVisible<T>(
  objet: T | null | undefined,
  peutVoir: (objet: T) => boolean,
  message: string,
): T {
  if (objet === null || objet === undefined || !peutVoir(objet)) throw new ErreurMetier(message);
  return objet;
}

// --- Activités ---

/** À passer à `select` pour relire ce que les règles d'une activité utilisent. */
export const CHAMPS_DROITS_ACTIVITE = {
  commission: true,
  statut: true,
  responsableId: true,
  participants: { select: { compteId: true } },
} as const;

export interface ActiviteDroits {
  commission: string;
  statut: StatutActivite;
  responsableId: string | null;
  participants: { compteId: string }[];
}

const surActivite = ({ commission, responsableId, participants }: ActiviteDroits) => ({
  commission,
  affectes: [responsableId, ...participants.map(({ compteId }) => compteId)],
});

export function peutVoirActivite(
  profil: Profil,
  { commission }: Pick<ActiviteDroits, "commission">,
): boolean {
  return permis(profil, "voirActivite", { commission });
}

export function peutCreerActivite(profil: Profil, commission: string): boolean {
  return permis(profil, "creerActivite", { commission });
}

/** Titre, description, échéance, priorité, étiquettes, jalon, responsable et participants. */
export function peutModifierActivite(profil: Profil, activite: ActiviteDroits): boolean {
  return permis(profil, "modifierActivite", surActivite(activite));
}

/** Changer la commission d'une activité : il faut gérer les deux. */
export function peutDeplacerActivite(
  profil: Profil,
  activite: ActiviteDroits,
  versCommission: string,
): boolean {
  return peutModifierActivite(profil, activite) && peutCreerActivite(profil, versCommission);
}

/** Une activité ne se rattache qu'à un jalon transversal ou de sa commission. */
export function peutRattacherJalon(
  profil: Profil,
  activite: ActiviteDroits,
  jalon: JalonDroits,
): boolean {
  return (
    peutModifierActivite(profil, activite) &&
    (jalon.commission === null || jalon.commission === activite.commission)
  );
}

export function peutChangerStatutActivite(
  profil: Profil,
  activite: ActiviteDroits,
  nouveau: StatutActivite,
): boolean {
  const cloture = estClos(activite.statut) || estClos(nouveau);
  return permis(profil, cloture ? "cloreActivite" : "avancerActivite", surActivite(activite));
}

/** Sur une activité close, réservé à qui peut la rouvrir. */
export function peutModifierAvancement(profil: Profil, activite: ActiviteDroits): boolean {
  return peutChangerStatutActivite(profil, activite, activite.statut);
}

/** Cocher ou décocher. Sur une activité close, réservé à qui peut la rouvrir. */
export function peutCocherSousTache(profil: Profil, activite: ActiviteDroits): boolean {
  return (
    permis(profil, "cocherSousTache", surActivite(activite)) &&
    (!estClos(activite.statut) || permis(profil, "cloreActivite", surActivite(activite)))
  );
}

/** Ajouter, renommer, ordonner, supprimer. */
export function peutGererSousTaches(profil: Profil, activite: ActiviteDroits): boolean {
  return permis(profil, "gererSousTaches", surActivite(activite));
}

/**
 * Le compte CIBLE peut-il être responsable ou participant ? À vérifier pour chaque compte
 * ajouté, en plus du droit de l'acteur à modifier l'activité.
 */
export function peutEtreAffecte(cible: Profil, commission: string): boolean {
  return permis(cible, "etreAffecte", { commission });
}

/** L'export ne contient que les activités de `commissionsVisibles`. */
export function peutExporterActivites(profil: Profil): boolean {
  return permisEnGeneral(profil, "exporterActivites");
}

/** Commissions dont le compte voit les activités : `where: { commission: { in: … } }`. */
export function commissionsVisibles(profil: Profil): CommissionId[] {
  return IDS_COMMISSION.filter((commission) => peutVoirActivite(profil, { commission }));
}

// --- Jalons ---

export interface JalonDroits {
  /** `null` : jalon transversal, géré par l'administrateur seul. */
  commission: string | null;
}

export function peutVoirJalon(profil: Profil): boolean {
  return permisEnGeneral(profil, "voirJalon");
}

/**
 * Créer, modifier, changer le statut, supprimer. Pour changer la commission d'un jalon,
 * à vérifier pour l'ancienne et pour la nouvelle.
 */
export function peutGererJalon(profil: Profil, { commission }: JalonDroits): boolean {
  return permis(profil, "gererJalon", { commission });
}

/** Reprendre les jalons de la feuille de route publique. */
export function peutInitialiserJalons(profil: Profil): boolean {
  return permisEnGeneral(profil, "initialiserJalons");
}

// --- Commentaires ---

export interface CommentaireDroits {
  auteurId: string;
  supprimeLe: Date | null;
  activite: Pick<ActiviteDroits, "commission">;
}

export const CHAMPS_DROITS_COMMENTAIRE = {
  auteurId: true,
  supprimeLe: true,
  activite: { select: { commission: true } },
} as const;

const surCommentaire = ({ auteurId, activite: { commission } }: CommentaireDroits) => ({
  commission,
  auteurId,
});

export function peutVoirCommentaire(profil: Profil, commentaire: CommentaireDroits): boolean {
  return commentaire.supprimeLe === null && peutVoirActivite(profil, commentaire.activite);
}

export function peutCommenter(
  profil: Profil,
  { commission }: Pick<ActiviteDroits, "commission">,
): boolean {
  return peutVoirActivite(profil, { commission }) && permis(profil, "commenter", { commission });
}

/** L'auteur perd ce droit s'il ne voit plus l'activité. */
export function peutModifierCommentaire(
  profil: Profil,
  commentaire: CommentaireDroits,
): boolean {
  return (
    peutVoirCommentaire(profil, commentaire) &&
    permis(profil, "modifierCommentaire", surCommentaire(commentaire))
  );
}

export function peutSupprimerCommentaire(
  profil: Profil,
  commentaire: CommentaireDroits,
): boolean {
  return (
    peutVoirCommentaire(profil, commentaire) &&
    permis(profil, "supprimerCommentaire", surCommentaire(commentaire))
  );
}

/** Le compte CIBLE peut-il être mentionné ? Seulement s'il voit l'activité. */
export function peutEtreMentionne(
  cible: Profil,
  activite: Pick<ActiviteDroits, "commission">,
): boolean {
  return peutVoirActivite(cible, activite);
}

// --- Comptes rendus ---

export const CHAMPS_DROITS_COMPTE_RENDU = { commission: true, statut: true } as const;

export interface CompteRenduDroits {
  /** `null` : réunion plénière, gérée par l'administrateur seul. */
  commission: string | null;
  statut: StatutCompteRendu;
}

export function peutVoirCompteRendu(
  profil: Profil,
  { commission, statut }: CompteRenduDroits,
): boolean {
  if (permis(profil, "voirCompteRendu", { commission })) return true;
  return commission === null && statut === "VALIDE" && permisEnGeneral(profil, "voirPleniereValidee");
}

/** Filtre Prisma équivalent à `peutVoirCompteRendu`, pour les listes. */
export function filtreComptesRendusVisibles(profil: Profil) {
  return {
    OR: STATUTS_COMPTE_RENDU.flatMap((statut) => [
      {
        statut,
        commission: {
          in: IDS_COMMISSION.filter((commission) =>
            peutVoirCompteRendu(profil, { commission, statut }),
          ),
        },
      },
      ...(peutVoirCompteRendu(profil, { commission: null, statut })
        ? [{ statut, commission: null }]
        : []),
    ]),
  };
}

export function peutCreerCompteRendu(
  profil: Profil,
  { commission }: Pick<CompteRenduDroits, "commission">,
): boolean {
  return permis(profil, "gererCompteRendu", { commission });
}

/** Contenu, présents, décisions, actions et pièces jointes. Refusé une fois validé. */
export function peutModifierCompteRendu(profil: Profil, compteRendu: CompteRenduDroits): boolean {
  return compteRendu.statut === "BROUILLON" && peutCreerCompteRendu(profil, compteRendu);
}

export function peutValiderCompteRendu(profil: Profil, compteRendu: CompteRenduDroits): boolean {
  return peutModifierCompteRendu(profil, compteRendu);
}

/** Repasser un compte rendu validé en brouillon. */
export function peutRouvrirCompteRendu(
  profil: Profil,
  { commission, statut }: CompteRenduDroits,
): boolean {
  return statut === "VALIDE" && permis(profil, "rouvrirCompteRendu", { commission });
}

export function peutSupprimerCompteRendu(
  profil: Profil,
  { commission, statut }: CompteRenduDroits,
): boolean {
  return statut === "BROUILLON" && permis(profil, "supprimerCompteRendu", { commission });
}

/**
 * Convertir une action décidée en activité. Le compte rendu doit être validé (une
 * décision encore en brouillon peut changer) ; le lien créé ne modifie pas son contenu.
 */
export function peutConvertirAction(
  profil: Profil,
  compteRendu: CompteRenduDroits,
  versCommission: string,
): boolean {
  return (
    compteRendu.statut === "VALIDE" &&
    peutCreerCompteRendu(profil, compteRendu) &&
    peutCreerActivite(profil, versCommission)
  );
}

// --- Budget ---

export const CHAMPS_DROITS_DEPENSE = {
  statut: true,
  saisieParId: true,
  modifieeParId: true,
  valideeParId: true,
  montantFcfa: true,
  annuleeLe: true,
  approbations: { select: { approbateurId: true, annuleeLe: true } },
  ligne: { select: { commission: true } },
} as const;

export interface DepenseDroits {
  statut: StatutDepense;
  saisieParId: string;
  modifieeParId: string | null;
  valideeParId: string | null;
  montantFcfa: number;
  /** Annulée : plus aucune opération, seulement la lecture. */
  annuleeLe: Date | null;
  /** Tout l'historique, approbations annulées comprises. */
  approbations: { approbateurId: string; annuleeLe: Date | null }[];
  ligne: { commission: string };
}

const surDepense = ({ saisieParId, ligne: { commission } }: DepenseDroits) => ({
  commission,
  auteurId: saisieParId,
});

/** Synthèse globale, tous montants. */
export function peutVoirBudgetGlobal(profil: Profil): boolean {
  return permisEnGeneral(profil, "voirBudgetGlobal");
}

/** Lignes, dépenses et synthèse d'UNE commission. */
export function peutVoirBudgetCommission(profil: Profil, commission: string): boolean {
  return permis(profil, "voirBudgetCommission", { commission });
}

/** Commissions dont le compte voit les montants. Vide : ne renvoyer aucun montant. */
export function commissionsBudgetVisibles(profil: Profil): CommissionId[] {
  return IDS_COMMISSION.filter((commission) => peutVoirBudgetCommission(profil, commission));
}

/** Créer, modifier, supprimer (la base refuse de supprimer une ligne qui a des dépenses). */
export function peutGererLigneBudget(profil: Profil, commission: string): boolean {
  return permis(profil, "gererLigneBudget", { commission });
}

export function peutImporterBudget(profil: Profil): boolean {
  return permisEnGeneral(profil, "importerBudget");
}

export function peutExporterBudget(profil: Profil): boolean {
  return permisEnGeneral(profil, "exporterBudget");
}

export function peutVoirDepense(profil: Profil, depense: DepenseDroits): boolean {
  return peutVoirBudgetCommission(profil, depense.ligne.commission);
}

export function peutSaisirDepense(profil: Profil, commission: string): boolean {
  return permis(profil, "saisirDepense", { commission });
}

/**
 * Modifier, supprimer, ou changer les justificatifs, avant validation et hors annulation. Toute
 * modification doit renseigner `modifieeParId`. Si la dépense change de ligne, vérifier
 * aussi `peutSaisirDepense` pour la commission de la nouvelle ligne.
 */
export function peutModifierDepense(profil: Profil, depense: DepenseDroits): boolean {
  return (
    depense.annuleeLe === null &&
    depense.valideeParId === null &&
    depense.statut === "ENGAGEE" &&
    peutSaisirDepense(profil, depense.ligne.commission) &&
    permis(profil, "modifierDepense", surDepense(depense))
  );
}

/** Une dépense qui a été approuvée, même si c'est annulé, garde son historique. */
export function peutSupprimerDepense(profil: Profil, depense: DepenseDroits): boolean {
  return depense.approbations.length === 0 && peutModifierDepense(profil, depense);
}

/** Approbations en cours, c'est-à-dire non annulées. */
function approbationsEnCours({ approbations }: Pick<DepenseDroits, "approbations">) {
  return approbations.filter(({ annuleeLe }) => annuleeLe === null);
}

/** Nombre d'approbations exigé aujourd'hui. `null` : aucun seuil défini. */
export function approbationsRequises(montantFcfa: number, seuilFcfa: number | null): number {
  return seuilFcfa !== null && montantFcfa > seuilFcfa ? 2 : 1;
}

/**
 * Ce qu'il faut à une dépense et ce qui lui manque. Validée : le seuil du jour ne compte
 * plus. Non validée : il manque au moins une approbation, même si le seuil a été relevé
 * depuis, car un changement de seuil ne valide rien tout seul.
 */
export function etatApprobation(depense: DepenseDroits, seuilFcfa: number | null) {
  const obtenues = approbationsEnCours(depense).length;
  // Annulée : plus aucune approbation n'est attendue.
  if (depense.annuleeLe !== null) {
    return { requises: obtenues, manquantes: 0, administrateurRequis: false };
  }
  if (depense.valideeParId !== null) {
    return { requises: Math.max(obtenues, 1), manquantes: 0, administrateurRequis: false };
  }
  const requises = approbationsRequises(depense.montantFcfa, seuilFcfa);
  return {
    requises,
    manquantes: Math.max(requises - obtenues, 1),
    /** La prochaine approbation est la seconde d'une dépense au-delà du seuil. */
    administrateurRequis: requises > 1 && obtenues > 0,
  };
}

/**
 * Peut-il donner la prochaine approbation ? Jamais celui qui a saisi la dépense, l'a
 * modifiée en dernier ou l'a déjà approuvée, même administrateur.
 */
export function peutValiderDepense(
  profil: Profil,
  depense: DepenseDroits,
  seuilFcfa: number | null,
): boolean {
  const { administrateurRequis } = etatApprobation(depense, seuilFcfa);
  return (
    depense.annuleeLe === null &&
    depense.valideeParId === null &&
    depense.statut === "ENGAGEE" &&
    profil.id !== depense.saisieParId &&
    profil.id !== depense.modifieeParId &&
    approbationsEnCours(depense).every(({ approbateurId }) => approbateurId !== profil.id) &&
    permis(
      profil,
      administrateurRequis ? "secondeApprobationDepense" : "validerDepense",
      surDepense(depense),
    )
  );
}

export function peutVoirSeuilApprobation(profil: Profil): boolean {
  return permisEnGeneral(profil, "voirSeuilApprobation");
}

export function peutReglerSeuilApprobation(profil: Profil): boolean {
  return permisEnGeneral(profil, "reglerSeuilApprobation");
}

/** Payer : seule étape après la validation, hors annulation. */
export function peutPayerDepense(profil: Profil, depense: DepenseDroits): boolean {
  return (
    depense.annuleeLe === null &&
    depense.valideeParId !== null &&
    depense.statut === "ENGAGEE" &&
    permis(profil, "payerDepense", surDepense(depense))
  );
}

/** Quel que soit l'état de la dépense, mais une seule fois. */
export function peutAnnulerDepense(profil: Profil, depense: DepenseDroits): boolean {
  return depense.annuleeLe === null && permis(profil, "annulerDepense", surDepense(depense));
}

// --- Pièces jointes : droits de leur parent ---

/** Parent d'une pièce : exactement un des trois. Toute autre combinaison est refusée. */
export interface ParentPieceDroits {
  activite?: ActiviteDroits | null;
  compteRendu?: CompteRenduDroits | null;
  depense?: DepenseDroits | null;
}

export interface PieceJointeDroits extends ParentPieceDroits {
  auteurId: string;
  supprimeeLe: Date | null;
}

export const CHAMPS_DROITS_PIECE = {
  auteurId: true,
  supprimeeLe: true,
  activite: { select: CHAMPS_DROITS_ACTIVITE },
  compteRendu: { select: CHAMPS_DROITS_COMPTE_RENDU },
  depense: { select: CHAMPS_DROITS_DEPENSE },
} as const;

function selonParent(
  { activite, compteRendu, depense }: ParentPieceDroits,
  regles: {
    activite: (activite: ActiviteDroits) => boolean;
    compteRendu: (compteRendu: CompteRenduDroits) => boolean;
    depense: (depense: DepenseDroits) => boolean;
  },
): boolean {
  if ([activite, compteRendu, depense].filter(Boolean).length !== 1) return false;
  if (activite) return regles.activite(activite);
  if (compteRendu) return regles.compteRendu(compteRendu);
  return depense ? regles.depense(depense) : false;
}

/** Voir et télécharger. À revérifier à chaque téléchargement. */
export function peutVoirPieceJointe(profil: Profil, piece: PieceJointeDroits): boolean {
  const { auteurId } = piece;
  return (
    piece.supprimeeLe === null &&
    selonParent(piece, {
      activite: (activite) => peutVoirActivite(profil, activite),
      compteRendu: (compteRendu) => peutVoirCompteRendu(profil, compteRendu),
      // Voir une dépense ne suffit pas pour ouvrir ses justificatifs.
      depense: (depense) =>
        peutVoirDepense(profil, depense) &&
        permis(profil, "voirJustificatif", { ...surDepense(depense), auteurId }),
    })
  );
}

/** Ex. `peutJoindrePiece(profil, { activite })`. */
export function peutJoindrePiece(profil: Profil, parent: ParentPieceDroits): boolean {
  return selonParent(parent, {
    activite: (activite) => permis(profil, "joindreAActivite", surActivite(activite)),
    compteRendu: (compteRendu) => peutModifierCompteRendu(profil, compteRendu),
    depense: (depense) => peutModifierDepense(profil, depense),
  });
}

/** Sur une activité, l'auteur du dépôt perd ce droit s'il ne peut plus y joindre. */
export function peutSupprimerPieceJointe(profil: Profil, piece: PieceJointeDroits): boolean {
  const { auteurId } = piece;
  return (
    piece.supprimeeLe === null &&
    peutJoindrePiece(profil, piece) &&
    selonParent(piece, {
      activite: (activite) =>
        permis(profil, "supprimerPieceActivite", { ...surActivite(activite), auteurId }),
      compteRendu: () => true,
      depense: () => true,
    })
  );
}

// --- Tableau de bord, appartenances et trésorerie ---

/**
 * Avancement global, sans montant : des NOMBRES par pôle et par commission. Le titre ou
 * le détail d'une activité ne va qu'à qui la voit (`commissionsVisibles`).
 */
export function peutVoirTableauDeBord(profil: Profil): boolean {
  return permisEnGeneral(profil, "voirTableauDeBord");
}

/** Liste des membres d'une commission (pour attribuer ou mentionner). */
export function peutVoirMembresCommission(profil: Profil, commission: string): boolean {
  return permis(profil, "voirMembresCommission", { commission });
}

/** Ajouter, retirer, changer le rôle d'un compte dans une commission. */
export function peutGererAppartenances(profil: Profil): boolean {
  return permisEnGeneral(profil, "gererAppartenances");
}

/** Donner ou retirer l'habilitation « trésorerie ». */
export function peutGererTresorerie(profil: Profil): boolean {
  return permisEnGeneral(profil, "gererTresorerie");
}
