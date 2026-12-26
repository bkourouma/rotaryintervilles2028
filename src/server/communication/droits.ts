// LE module des droits de la communication : aucune autre règle d'accès ailleurs. Même
// principe que `src/server/projet/droits.ts` :
//
// - `REGLAGES` et `REGLAGES_GENERAUX` disent QUI peut faire quoi : c'est la seule chose
//   à modifier pour ouvrir ou restreindre une opération.
// - Les fonctions combinent ces réglages. Une fonction par règle.
//
// Fonctions pures. Un compte désactivé n'a aucun droit. `exiger` et `exigerVisible`
// (refus) se prennent dans `src/server/projet/droits.ts`.
import type { Profil as ProfilProjet } from "@/server/projet/droits";
import { IDS_COMMISSION } from "@/server/projet/referentiel";

import { TYPES_CIBLE, type StatutCampagne, type TypeCible } from "./constantes";
import type { CibleAudience } from "./validation/audiences";

/**
 * Profil relu par `src/server/projet/profil.ts`, qui charge aussi l'habilitation. Le type
 * du projet ne la nomme pas : elle est facultative ici, et absente elle vaut « non ».
 */
export interface Profil extends ProfilProjet {
  /** Habilitation « communication ». Appartenir à la commission du même nom ne la donne pas. */
  communication?: boolean;
}

// --- Réglages ---

/**
 * À quel titre un compte agit :
 * - TOUT_COMPTE : tout compte actif ;
 * - ADMINISTRATEUR : rôle du compte ;
 * - COMMUNICATION : habilitation du compte ;
 * - RESPONSABLE : responsable de la commission à laquelle la cible est bornée. Une cible
 *   non bornée (tout le comité, un rôle…) n'en a pas.
 */
type TitreDuCompte = "TOUT_COMPTE" | "ADMINISTRATEUR" | "COMMUNICATION";
type Titre = TitreDuCompte | "RESPONSABLE";

/** Écrire à une cible, et voir l'historique : une ligne par type de cible. */
export const REGLAGES = {
  ecrire: {
    INSCRITS: ["ADMINISTRATEUR", "COMMUNICATION"],
    CLUBS: ["ADMINISTRATEUR", "COMMUNICATION"],
    COMITE: ["ADMINISTRATEUR", "RESPONSABLE"],
  },
  voirHistorique: {
    INSCRITS: ["ADMINISTRATEUR", "COMMUNICATION"],
    CLUBS: ["ADMINISTRATEUR", "COMMUNICATION"],
    COMITE: ["TOUT_COMPTE"],
  },
} as const satisfies Record<string, Record<TypeCible, readonly Titre[]>>;

/** Opérations sans cible. */
export const REGLAGES_GENERAUX = {
  gererModeles: ["ADMINISTRATEUR", "COMMUNICATION"],
  exporterCampagne: ["ADMINISTRATEUR", "COMMUNICATION"],
  voirDesinscriptions: ["ADMINISTRATEUR", "COMMUNICATION"],
  desabonnerContact: ["ADMINISTRATEUR", "COMMUNICATION"],
  retablirContact: ["ADMINISTRATEUR"],
  gererHabilitations: ["ADMINISTRATEUR"],
} as const satisfies Record<string, readonly TitreDuCompte[]>;

/** Ce que les règles utilisent d'une cible. Une campagne enregistrée convient. */
export interface CibleDroits {
  typeCible: TypeCible;
  /** Commission à laquelle la cible est bornée, ou `null`. */
  commission: string | null;
}

export interface CampagneDroits extends CibleDroits {
  auteurId: string;
  statut: StatutCampagne;
}

/**
 * Cible vue par les règles : `peutEcrire(profil, cibleDroits(cible))`. Donne aussi les
 * colonnes `typeCible` et `commission` à enregistrer avec `filtres`, sans autre calcul :
 * les droits d'une campagne s'y fient.
 */
export function cibleDroits(cible: CibleAudience): CibleDroits {
  return {
    typeCible: cible.type,
    commission:
      cible.type === "COMITE" && cible.selection === "COMMISSION" ? cible.commission : null,
  };
}

function possede(profil: Profil, titre: Titre, commission: string | null): boolean {
  switch (titre) {
    case "TOUT_COMPTE":
      return true;
    case "ADMINISTRATEUR":
      return profil.role === "ADMINISTRATEUR";
    case "COMMUNICATION":
      return profil.communication === true;
    case "RESPONSABLE":
      return (
        commission !== null &&
        profil.appartenances.some((a) => a.commission === commission && a.role === "RESPONSABLE")
      );
  }
}

function permis(
  profil: Profil,
  operation: keyof typeof REGLAGES,
  { typeCible, commission }: CibleDroits,
): boolean {
  const titres: readonly Titre[] = REGLAGES[operation][typeCible];
  return profil.actif && titres.some((titre) => possede(profil, titre, commission));
}

function permisEnGeneral(profil: Profil, operation: keyof typeof REGLAGES_GENERAUX): boolean {
  return (
    profil.actif &&
    REGLAGES_GENERAUX[operation].some((titre) => possede(profil, titre, null))
  );
}

// --- Campagnes ---

/** Écrire à une cible : aperçu de l'audience, création, essai et lancement d'une campagne. */
export function peutEcrire(profil: Profil, cible: CibleDroits): boolean {
  return permis(profil, "ecrire", cible);
}

/**
 * Modifier, lancer, planifier, annuler, reprendre les échecs, produire les liens WhatsApp
 * et marquer comme envoyé. Changer la cible : vérifier aussi `peutEcrire` sur la nouvelle.
 */
export function peutGererCampagne(profil: Profil, campagne: CampagneDroits): boolean {
  return peutEcrire(profil, campagne);
}

/**
 * Voir une campagne : contenu, statut et NOMBRES. Un brouillon n'est pas encore de
 * l'historique : seuls son auteur et ceux qui peuvent l'envoyer le voient.
 */
export function peutVoirCampagne(profil: Profil, campagne: CampagneDroits): boolean {
  return (
    permis(profil, "voirHistorique", campagne) &&
    (campagne.statut !== "BROUILLON" ||
      campagne.auteurId === profil.id ||
      peutEcrire(profil, campagne))
  );
}

/** Filtre Prisma équivalent à `peutVoirCampagne`, pour les listes. */
export function filtreCampagnesVisibles(profil: Profil) {
  return {
    OR: TYPES_CIBLE.flatMap((typeCible) => {
      if (!permis(profil, "voirHistorique", { typeCible, commission: null })) return [];
      if (peutEcrire(profil, { typeCible, commission: null })) return [{ typeCible }];
      const commissions = IDS_COMMISSION.filter((commission) =>
        peutEcrire(profil, { typeCible, commission }),
      );
      return [
        { typeCible, statut: { not: "BROUILLON" as const } },
        { typeCible, auteurId: profil.id },
        { typeCible, commission: { in: commissions } },
      ];
    }),
  };
}

/** Voir les destinataires un par un : noms, adresses, numéros, erreurs. */
export function peutVoirDestinataires(profil: Profil, campagne: CampagneDroits): boolean {
  return (
    peutVoirCampagne(profil, campagne) &&
    (campagne.auteurId === profil.id || peutEcrire(profil, campagne))
  );
}

/**
 * Exporter les résultats en CSV. L'export contient des coordonnées : il faut aussi pouvoir
 * voir les destinataires. L'habilitation n'ouvre donc pas l'export d'une campagne au comité.
 */
export function peutExporterCampagne(profil: Profil, campagne: CampagneDroits): boolean {
  return permisEnGeneral(profil, "exporterCampagne") && peutVoirDestinataires(profil, campagne);
}

// --- Modèles ---

/** Créer, modifier, supprimer un modèle ; initialiser les modèles fournis. */
export function peutGererModeles(profil: Profil): boolean {
  return permisEnGeneral(profil, "gererModeles");
}

/** Lire les modèles et s'en servir : tout compte qui peut écrire à au moins une cible. */
export function peutUtiliserModeles(profil: Profil): boolean {
  return (
    peutGererModeles(profil) ||
    TYPES_CIBLE.some((typeCible) =>
      [null, ...IDS_COMMISSION].some((commission) =>
        peutEcrire(profil, { typeCible, commission }),
      ),
    )
  );
}

// --- Désinscriptions et habilitations ---

/** Liste des adresses et des numéros désabonnés. */
export function peutVoirDesinscriptions(profil: Profil): boolean {
  return permisEnGeneral(profil, "voirDesinscriptions");
}

/** Désabonner une adresse ou un numéro, à la demande de la personne. */
export function peutDesabonnerContact(profil: Profil): boolean {
  return permisEnGeneral(profil, "desabonnerContact");
}

/** Lever un désabonnement : la seule voie de retour. */
export function peutRetablirContact(profil: Profil): boolean {
  return permisEnGeneral(profil, "retablirContact");
}

/** Accorder, retirer ou lister l'habilitation « communication ». */
export function peutGererHabilitations(profil: Profil): boolean {
  return permisEnGeneral(profil, "gererHabilitations");
}
