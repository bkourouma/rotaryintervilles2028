// LE module des droits des sponsors : aucune autre règle d'accès ailleurs. Même principe
// que `src/server/projet/droits.ts` :
//
// - `REGLAGES` dit QUI peut faire quoi : c'est la seule chose à modifier pour ouvrir ou
//   restreindre une opération.
// - Les fonctions ajoutent les conditions qui tiennent à l'ÉTAT de l'objet (versement
//   validé, annulé…). Une fonction par règle.
//
// Fonctions pures. Un compte désactivé n'a aucun droit. `exiger` et `exigerVisible`
// (refus) se prennent dans `src/server/projet/droits.ts`.
//
// Les entreprises, les contacts et les montants sont confidentiels, y compris au sein du
// comité : ni la trésorerie ni la commission Sponsoring & partenariats n'y donnent accès.
// La lecture publique des sponsors confirmés ne passe pas par ces règles : `public/`.
import { peutVoirDocument, type DocumentDroits } from "@/server/documents/droits";
import type { Profil } from "@/server/projet/droits";

/** Compte vu par les règles des sponsors et du budget. */
export interface ProfilSponsoring extends Profil {
  /** Habilitation « sponsoring ». */
  sponsoring: boolean;
}

/**
 * Ajoute l'habilitation au type d'un profil chargé par `src/server/projet/profil.ts`, qui
 * la lit déjà en base. Un profil qui ne la porte pas n'est pas habilité.
 *
 *   const cible = await chargerProfil(id, tx);
 *   exiger(cible !== null && peutEtreCharge(versProfilSponsoring(cible)));
 */
export function versProfilSponsoring(profil: Profil): ProfilSponsoring {
  return { ...profil, sponsoring: "sponsoring" in profil && profil.sponsoring === true };
}

// --- Réglages ---

/**
 * À quel titre un compte agit :
 * - TOUT_COMPTE : tout compte actif ;
 * - ADMINISTRATEUR : rôle du compte ;
 * - SPONSORING : habilitation du compte.
 */
type Titre = "TOUT_COMPTE" | "ADMINISTRATEUR" | "SPONSORING";

export const REGLAGES = {
  /** Entreprises, contacts, échanges, contreparties, montants, justificatifs et preuves. */
  voirSponsors: ["ADMINISTRATEUR", "SPONSORING"],
  /** Créer et modifier tout ce qui précède, étapes et affichage public compris. */
  gererSponsors: ["ADMINISTRATEUR", "SPONSORING"],
  importerSponsors: ["ADMINISTRATEUR", "SPONSORING"],
  exporterSponsors: ["ADMINISTRATEUR", "SPONSORING"],
  /** Jamais celui qui a saisi ou modifié la réception, quel que soit ce réglage. */
  validerVersement: ["ADMINISTRATEUR", "SPONSORING"],
  /** Annuler un versement, quel que soit son état. Définitif. */
  annulerVersement: ["ADMINISTRATEUR"],
  /** Qui peut être porteur d'un dossier ou responsable d'une contrepartie. */
  etreCharge: ["ADMINISTRATEUR", "SPONSORING"],
  /** Montant de l'objectif global. */
  reglerObjectif: ["ADMINISTRATEUR"],
  /** Ordre des sponsors sur le site public. */
  ordonnerSponsors: ["ADMINISTRATEUR"],
  /** Donner ou retirer l'habilitation « sponsoring ». */
  gererHabilitation: ["ADMINISTRATEUR"],
  /** Nombre de sponsors confirmés et pourcentage de l'objectif : ni nom ni montant. */
  voirIndicateur: ["TOUT_COMPTE"],
} as const satisfies Record<string, readonly Titre[]>;

function possede(profil: ProfilSponsoring, titre: Titre): boolean {
  switch (titre) {
    case "TOUT_COMPTE":
      return true;
    case "ADMINISTRATEUR":
      return profil.role === "ADMINISTRATEUR";
    case "SPONSORING":
      return profil.sponsoring;
  }
}

function permis(profil: ProfilSponsoring, operation: keyof typeof REGLAGES): boolean {
  return profil.actif && REGLAGES[operation].some((titre) => possede(profil, titre));
}

// --- Module ---

/** Lire quoi que ce soit du module, hors indicateur. */
export function peutVoirSponsors(profil: ProfilSponsoring): boolean {
  return permis(profil, "voirSponsors");
}

/**
 * Entreprises, contacts, étapes, conversion d'une demande, logo, affichage public,
 * engagements, échéancier, échanges, contreparties et leurs preuves.
 */
export function peutGererSponsors(profil: ProfilSponsoring): boolean {
  return peutVoirSponsors(profil) && permis(profil, "gererSponsors");
}

export function peutImporterSponsors(profil: ProfilSponsoring): boolean {
  return peutGererSponsors(profil) && permis(profil, "importerSponsors");
}

export function peutExporterSponsors(profil: ProfilSponsoring): boolean {
  return peutVoirSponsors(profil) && permis(profil, "exporterSponsors");
}

export function peutReglerObjectif(profil: ProfilSponsoring): boolean {
  return permis(profil, "reglerObjectif");
}

export function peutOrdonnerSponsors(profil: ProfilSponsoring): boolean {
  return peutGererSponsors(profil) && permis(profil, "ordonnerSponsors");
}

export function peutGererHabilitationSponsoring(profil: ProfilSponsoring): boolean {
  return permis(profil, "gererHabilitation");
}

/** Indicateur agrégé, sans nom ni montant, ouvert à tout le comité. */
export function peutVoirIndicateurSponsoring(profil: ProfilSponsoring): boolean {
  return permis(profil, "voirIndicateur");
}

/**
 * Le compte CIBLE peut-il être porteur d'un dossier ou responsable d'une contrepartie ? À
 * vérifier en plus du droit de l'acteur, et de nouveau avant de notifier le compte.
 */
export function peutEtreCharge(cible: ProfilSponsoring): boolean {
  return peutVoirSponsors(cible) && permis(cible, "etreCharge");
}

// --- Versements ---

/** À passer à `select` pour relire ce que les règles d'un versement utilisent. */
export const CHAMPS_DROITS_VERSEMENT = {
  montantRecuFcfa: true,
  recuSaisiParId: true,
  recuModifieParId: true,
  valideParId: true,
  annuleLe: true,
} as const;

export interface VersementDroits {
  /** `null` : versement attendu, rien n'est encore reçu. */
  montantRecuFcfa: number | null;
  recuSaisiParId: string | null;
  recuModifieParId: string | null;
  valideParId: string | null;
  annuleLe: Date | null;
}

const estVerrouille = ({ valideParId, annuleLe }: VersementDroits) =>
  valideParId !== null || annuleLe !== null;

/**
 * Modifier l'échéance, saisir ou modifier la réception, ajouter ou retirer un justificatif.
 * Toute modification d'une réception déjà saisie et tout changement de justificatif doivent
 * renseigner `recuModifieParId`.
 */
export function peutModifierVersement(
  profil: ProfilSponsoring,
  versement: VersementDroits,
): boolean {
  return !estVerrouille(versement) && peutGererSponsors(profil);
}

/**
 * Avant validation et annulation seulement : après validation, il ne reste que l'annulation. Le service refuse en
 * plus un versement qui a eu un justificatif, même retiré.
 */
export function peutSupprimerVersement(
  profil: ProfilSponsoring,
  versement: VersementDroits,
): boolean {
  return peutModifierVersement(profil, versement);
}

/**
 * Valider une réception. Jamais celui qui l'a saisie, ou qui a modifié en dernier la
 * réception ou ses justificatifs, même administrateur. Le service écarte en plus les
 * modificateurs précédents et exige un justificatif.
 */
export function peutValiderVersement(
  profil: ProfilSponsoring,
  versement: VersementDroits,
): boolean {
  return (
    !estVerrouille(versement) &&
    versement.montantRecuFcfa !== null &&
    // Sans auteur connu, impossible de garantir que ce n'est pas le même compte.
    versement.recuSaisiParId !== null &&
    profil.id !== versement.recuSaisiParId &&
    profil.id !== versement.recuModifieParId &&
    peutVoirSponsors(profil) &&
    permis(profil, "validerVersement")
  );
}

/** Annuler un versement, validé ou non, avec motif, une seule fois. */
export function peutAnnulerVersement(
  profil: ProfilSponsoring,
  versement: VersementDroits,
): boolean {
  return versement.annuleLe === null && permis(profil, "annulerVersement");
}

// --- Justificatifs et preuves ---
// Pièces jointes propres au module (`PieceSponsor`), jamais dans la bibliothèque : seuls les
// comptes ayant accès au module les déposent, les listent et les ouvrent.

/** Parent d'une pièce : exactement un des deux. Toute autre combinaison est refusée. */
export interface ParentPieceSponsorDroits {
  versement?: VersementDroits | null;
  contrepartie?: { id: string } | null;
}

export interface PieceSponsorDroits extends ParentPieceSponsorDroits {
  retireeLe: Date | null;
}

export const CHAMPS_DROITS_PIECE_SPONSOR = {
  retireeLe: true,
  versement: { select: CHAMPS_DROITS_VERSEMENT },
  contrepartie: { select: { id: true } },
} as const;

/**
 * Voir et télécharger, quel que soit l'état du versement : validé ou annulé, ses
 * justificatifs restent lisibles. À revérifier à chaque téléchargement.
 */
export function peutVoirPieceSponsor(
  profil: ProfilSponsoring,
  { retireeLe }: Pick<PieceSponsorDroits, "retireeLe">,
): boolean {
  return retireeLe === null && peutVoirSponsors(profil);
}

/** Ex. `peutJoindrePieceSponsor(profil, { versement })`. */
export function peutJoindrePieceSponsor(
  profil: ProfilSponsoring,
  { versement, contrepartie }: ParentPieceSponsorDroits,
): boolean {
  if (versement && !contrepartie) return peutModifierVersement(profil, versement);
  return Boolean(contrepartie && !versement) && peutGererSponsors(profil);
}

export function peutRetirerPieceSponsor(
  profil: ProfilSponsoring,
  piece: PieceSponsorDroits,
): boolean {
  return peutVoirPieceSponsor(profil, piece) && peutJoindrePieceSponsor(profil, piece);
}

// --- Documents de la bibliothèque ---

/**
 * Citer un document de la bibliothèque sur un versement ou une contrepartie : tout document
 * que le compte voit. Simple référence, qui ne vaut ni justificatif ni preuve et n'ouvre
 * aucun droit sur le document. Le relire avec `CHAMPS_DROITS_DOCUMENT` de
 * `src/server/documents/droits.ts`.
 */
export function peutReferencerDocument(
  profil: ProfilSponsoring,
  document: DocumentDroits,
): boolean {
  return peutGererSponsors(profil) && peutVoirDocument(profil, document);
}
