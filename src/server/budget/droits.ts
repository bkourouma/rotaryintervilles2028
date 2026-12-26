// LE module des droits du budget (recettes, prévisions, rapports, arrêtés) : aucune autre
// règle d'accès ailleurs. Même principe que `src/server/projet/droits.ts`, qui garde les
// règles des lignes de budget et des dépenses :
//
// - `REGLAGES` dit QUI peut faire quoi : c'est la seule chose à modifier pour ouvrir ou
//   restreindre une opération.
// - Les fonctions ajoutent les conditions qui tiennent à l'ÉTAT de l'objet (recette
//   validée, annulée…). Une fonction par règle.
//
// Fonctions pures. Un compte désactivé n'a aucun droit. `exiger` et `exigerVisible`
// (refus) se prennent dans `src/server/projet/droits.ts`. Rien n'est public.
import { peutVoirDocument, type DocumentDroits } from "@/server/documents/droits";
import type { Profil } from "@/server/projet/droits";
import { peutVoirSponsors, type ProfilSponsoring } from "@/server/sponsors/droits";

export { versProfilSponsoring, type ProfilSponsoring } from "@/server/sponsors/droits";

// --- Réglages ---

/**
 * À quel titre un compte agit :
 * - TOUT_COMPTE : tout compte actif ;
 * - ADMINISTRATEUR : rôle du compte ;
 * - TRESORERIE : habilitation du compte.
 */
type Titre = "TOUT_COMPTE" | "ADMINISTRATEUR" | "TRESORERIE";

export const REGLAGES = {
  /** Recettes, prévisions, rapports et arrêtés, hors détail du sponsoring. */
  voirRapports: ["TOUT_COMPTE"],
  exporterRapports: ["TOUT_COMPTE"],
  /** Saisir, modifier, supprimer une recette avant sa validation. */
  gererRecette: ["ADMINISTRATEUR", "TRESORERIE"],
  /** Jamais celui qui l'a saisie ou modifiée, quel que soit ce réglage. */
  validerRecette: ["ADMINISTRATEUR", "TRESORERIE"],
  /** Annuler une recette validée. Définitif. */
  annulerRecette: ["ADMINISTRATEUR"],
  /** Créer, modifier, supprimer, importer. */
  gererPrevisions: ["ADMINISTRATEUR", "TRESORERIE"],
  /** Dates d'exercice et catégories de recettes. */
  reglerBudget: ["ADMINISTRATEUR"],
  arreterComptes: ["ADMINISTRATEUR"],
} as const satisfies Record<string, readonly Titre[]>;

function possede(profil: Profil, titre: Titre): boolean {
  switch (titre) {
    case "TOUT_COMPTE":
      return true;
    case "ADMINISTRATEUR":
      return profil.role === "ADMINISTRATEUR";
    case "TRESORERIE":
      return profil.tresorerie;
  }
}

function permis(profil: Profil, operation: keyof typeof REGLAGES): boolean {
  return profil.actif && REGLAGES[operation].some((titre) => possede(profil, titre));
}

// --- Rapports ---

/** Tableau de bord, trésorerie, situations, compte rendu, recettes, prévisions, arrêtés. */
export function peutVoirRapports(profil: Profil): boolean {
  return permis(profil, "voirRapports");
}

export function peutExporterRapports(profil: Profil): boolean {
  return peutVoirRapports(profil) && permis(profil, "exporterRapports");
}

/**
 * Détail du sponsoring par entreprise. Refusé : ne renvoyer que le total, sans aucun nom,
 * y compris dans un export et dans un arrêté déjà enregistré.
 */
export function peutVoirDetailSponsoring(profil: ProfilSponsoring): boolean {
  return peutVoirRapports(profil) && peutVoirSponsors(profil);
}

// --- Recettes saisies à la main ---

/** À passer à `select` pour relire ce que les règles d'une recette utilisent. */
export const CHAMPS_DROITS_RECETTE = {
  saisieParId: true,
  modifieeParId: true,
  valideeParId: true,
  annuleeLe: true,
} as const;

export interface RecetteDroits {
  saisieParId: string;
  modifieeParId: string | null;
  valideeParId: string | null;
  annuleeLe: Date | null;
}

const estVerrouillee = ({ valideeParId, annuleeLe }: RecetteDroits) =>
  valideeParId !== null || annuleeLe !== null;

export function peutSaisirRecette(profil: Profil): boolean {
  return permis(profil, "gererRecette");
}

/** Toute modification, justificatif compris, doit renseigner `modifieeParId`. */
export function peutModifierRecette(profil: Profil, recette: RecetteDroits): boolean {
  return !estVerrouillee(recette) && permis(profil, "gererRecette");
}

/** Avant validation seulement : ensuite, il ne reste que l'annulation. */
export function peutSupprimerRecette(profil: Profil, recette: RecetteDroits): boolean {
  return peutModifierRecette(profil, recette);
}

/** Jamais celui qui l'a saisie ou modifiée en dernier, même administrateur. */
export function peutValiderRecette(profil: Profil, recette: RecetteDroits): boolean {
  return (
    !estVerrouillee(recette) &&
    profil.id !== recette.saisieParId &&
    profil.id !== recette.modifieeParId &&
    permis(profil, "validerRecette")
  );
}

/** Annuler une recette VALIDÉE, avec motif, une seule fois. */
export function peutAnnulerRecette(profil: Profil, recette: RecetteDroits): boolean {
  return (
    recette.valideeParId !== null &&
    recette.annuleeLe === null &&
    permis(profil, "annulerRecette")
  );
}

/**
 * Justificatif d'une recette : tout document que le compte voit, hors corbeille. Le
 * rattachement n'ouvre aucun droit sur le document. Relire celui-ci avec
 * `CHAMPS_DROITS_DOCUMENT` de `src/server/documents/droits.ts`.
 */
export function peutUtiliserJustificatif(profil: Profil, document: DocumentDroits): boolean {
  return peutSaisirRecette(profil) && peutVoirDocument(profil, document);
}

// --- Prévisions, paramètres et arrêtés ---

/** Créer, modifier, supprimer et importer les recettes prévues. */
export function peutGererPrevisions(profil: Profil): boolean {
  return permis(profil, "gererPrevisions");
}

/** Dates de l'exercice et catégories des recettes saisies à la main. */
export function peutReglerBudget(profil: Profil): boolean {
  return permis(profil, "reglerBudget");
}

/** Figer le compte rendu à une date. Un arrêté ne se modifie ni ne se supprime. */
export function peutArreterComptes(profil: Profil): boolean {
  return permis(profil, "arreterComptes");
}
