// LE module des droits de la bibliothèque de documents : aucune autre règle d'accès
// ailleurs. Même principe que `src/server/projet/droits.ts` :
//
// - `REGLAGES` et `REGLAGES_GENERAUX` disent QUI peut faire quoi : c'est la seule chose
//   à modifier pour ouvrir ou restreindre une opération.
// - Les fonctions ajoutent les conditions qui tiennent à l'ÉTAT du document (statut,
//   corbeille, visibilité). Une fonction par règle.
//
// Fonctions pures. Un compte désactivé n'a aucun droit. `exiger` et `exigerVisible`
// (refus) se prennent dans `src/server/projet/droits.ts`.
//
// Les documents sont strictement privés : aucune règle n'accorde quoi que ce soit sans
// profil, donc sans session.
import { ajouterJours, aujourdhui } from "@/server/projet/dates";
import { peutJoindrePiece, type ParentPieceDroits, type Profil } from "@/server/projet/droits";
import { IDS_COMMISSION, type CommissionId } from "@/server/projet/referentiel";

import {
  JOURS_AVANT_PURGE,
  JOURS_CORBEILLE,
  visibiliteParDefaut,
  VISIBILITES_DOCUMENT,
  visibilitesPossibles,
  type StatutDocument,
  type VisibiliteDocument,
} from "./constantes";

// --- Réglages ---

/**
 * À quel titre un compte agit sur un document ou un dossier :
 * - TOUT_COMPTE : tout compte actif ;
 * - ADMINISTRATEUR : rôle du compte ;
 * - RESPONSABLE : responsable de la commission de l'espace ;
 * - MEMBRE : appartient à la commission de l'espace, responsable compris ;
 * - NOMME : ajouté nommément à un document (`AccesDocument`) ; pour la visibilité seulement ;
 * - AUTEUR : a déposé le document ou créé le dossier.
 *
 * L'espace commun n'a ni RESPONSABLE ni MEMBRE.
 */
type Titre = "TOUT_COMPTE" | "ADMINISTRATEUR" | "RESPONSABLE" | "MEMBRE" | "NOMME" | "AUTEUR";

/** Opérations sur un document ou un dossier, dans l'espace d'une commission ou commun. */
export const REGLAGES = {
  // Visibilité : une ligne par valeur
  voirComite: ["TOUT_COMPTE"],
  voirCommission: ["ADMINISTRATEUR", "MEMBRE"],
  voirRestreint: ["ADMINISTRATEUR", "RESPONSABLE", "NOMME"],

  // Espace d'une commission (espace commun : `REGLAGES_GENERAUX`)
  /** Parcourir les dossiers. */
  voirEspace: ["ADMINISTRATEUR", "MEMBRE"],
  /** Déposer, créer et renommer des dossiers, ranger dans le même espace. */
  deposer: ["ADMINISTRATEUR", "MEMBRE"],
  /**
   * Titre, description, étiquettes, versions. L'auteur modifie son brouillon s'il le voit
   * et peut encore déposer dans l'espace.
   */
  modifierBrouillon: ["ADMINISTRATEUR", "MEMBRE"],

  // Tous les espaces (dans l'espace commun, il ne reste que l'administrateur et l'auteur)
  modifierValide: ["ADMINISTRATEUR", "RESPONSABLE"],
  /** Valider, archiver, repasser en brouillon. */
  changerStatut: ["ADMINISTRATEUR", "RESPONSABLE"],
  /** Visibilité et comptes nommément autorisés. */
  changerVisibilite: ["ADMINISTRATEUR", "RESPONSABLE"],
  /** Changer d'espace un document ou un dossier. */
  sortirDeLEspace: ["ADMINISTRATEUR", "RESPONSABLE"],
  supprimerDossier: ["ADMINISTRATEUR", "RESPONSABLE", "AUTEUR"],
  /** Mettre à la corbeille. L'auteur y met son brouillon, aux mêmes conditions. */
  supprimerDocument: ["ADMINISTRATEUR", "RESPONSABLE"],
  /** Il faut en plus pouvoir déposer dans l'espace. */
  restaurerDocument: ["ADMINISTRATEUR", "RESPONSABLE", "AUTEUR"],
  /** Suppression définitive : irréversible. */
  purgerDocument: ["ADMINISTRATEUR"],
  /** Journal d'un document : qui l'a téléchargé, modifié… */
  voirJournal: ["ADMINISTRATEUR", "RESPONSABLE"],
} as const satisfies Record<string, readonly Titre[]>;

/** Espace commun, et opérations sans objet. */
export const REGLAGES_GENERAUX = {
  voirEspaceCommun: ["TOUT_COMPTE"],
  deposerCommun: ["TOUT_COMPTE"],
  modifierBrouillonCommun: ["TOUT_COMPTE"],
  /** Journal de tous les documents, purgés compris. */
  voirJournalGeneral: ["ADMINISTRATEUR"],
} as const satisfies Record<string, readonly ("TOUT_COMPTE" | "ADMINISTRATEUR")[]>;

interface Contexte {
  /** `null` : espace commun. */
  commission: string | null;
  auteurId?: string;
  nommes?: readonly string[];
}

function possede(profil: Profil, titre: Titre, contexte: Contexte): boolean {
  const { commission, auteurId, nommes = [] } = contexte;
  const appartenance =
    commission === null
      ? undefined
      : profil.appartenances.find((a) => a.commission === commission);
  switch (titre) {
    case "TOUT_COMPTE":
      return true;
    case "ADMINISTRATEUR":
      return profil.role === "ADMINISTRATEUR";
    case "RESPONSABLE":
      return appartenance?.role === "RESPONSABLE";
    case "MEMBRE":
      return appartenance !== undefined;
    case "NOMME":
      return nommes.includes(profil.id);
    case "AUTEUR":
      return auteurId === profil.id;
  }
}

function permis(profil: Profil, operation: keyof typeof REGLAGES, contexte: Contexte): boolean {
  return profil.actif && REGLAGES[operation].some((titre) => possede(profil, titre, contexte));
}

function permisEnGeneral(profil: Profil, operation: keyof typeof REGLAGES_GENERAUX): boolean {
  return (
    profil.actif &&
    REGLAGES_GENERAUX[operation].some((titre) => possede(profil, titre, { commission: null }))
  );
}

// --- Espaces et dossiers ---

export interface EspaceDroits {
  /** `null` : espace commun. */
  commission: string | null;
}

export interface DossierDroits extends EspaceDroits {
  auteurId: string;
}

/**
 * Parcourir l'arborescence d'un espace. Un document COMITE rangé dans une commission est
 * visible de tous, mais ne renvoyer le nom de son dossier qu'à qui voit l'espace.
 */
export function peutVoirEspace(profil: Profil, { commission }: EspaceDroits): boolean {
  return commission === null
    ? permisEnGeneral(profil, "voirEspaceCommun")
    : permis(profil, "voirEspace", { commission });
}

/** Déposer un document, avec la visibilité par défaut de l'espace. */
export function peutDeposer(profil: Profil, { commission }: EspaceDroits): boolean {
  return commission === null
    ? permisEnGeneral(profil, "deposerCommun")
    : permis(profil, "deposer", { commission });
}

/** Déposer avec une visibilité choisie : autre que celle par défaut, il faut pouvoir la changer. */
export function peutDeposerAvecVisibilite(
  profil: Profil,
  { commission }: EspaceDroits,
  visibilite: VisibiliteDocument,
): boolean {
  return (
    peutDeposer(profil, { commission }) &&
    visibilitesPossibles(commission).includes(visibilite) &&
    (visibilite === visibiliteParDefaut(commission) ||
      permis(profil, "changerVisibilite", { commission }))
  );
}

/** Créer ou renommer un dossier, ou le ranger ailleurs dans le même espace. */
export function peutModifierDossiers(profil: Profil, espace: EspaceDroits): boolean {
  return peutVoirEspace(profil, espace) && peutDeposer(profil, espace);
}

/**
 * Déplacer un dossier. Vers un autre espace, tout son contenu suit : mettre à jour la
 * `commission` de ses sous-dossiers et documents, corbeille comprise.
 */
export function peutDeplacerDossier(
  profil: Profil,
  dossier: EspaceDroits,
  vers: EspaceDroits,
): boolean {
  return (
    peutModifierDossiers(profil, dossier) &&
    (dossier.commission === vers.commission ||
      (permis(profil, "sortirDeLEspace", { commission: dossier.commission }) &&
        peutModifierDossiers(profil, vers)))
  );
}

/** Dossier vide seulement (à vérifier par le service). */
export function peutSupprimerDossier(profil: Profil, dossier: DossierDroits): boolean {
  const { commission, auteurId } = dossier;
  return (
    peutModifierDossiers(profil, dossier) &&
    permis(profil, "supprimerDossier", { commission, auteurId })
  );
}

/** Commissions dont le compte peut parcourir l'espace. */
export function espacesVisibles(profil: Profil): CommissionId[] {
  return IDS_COMMISSION.filter((commission) => peutVoirEspace(profil, { commission }));
}

// --- Documents ---

export interface DocumentDroits {
  /** `null` : espace commun. */
  commission: string | null;
  auteurId: string;
  statut: StatutDocument;
  visibilite: VisibiliteDocument;
  supprimeLe: Date | null;
  acces: { compteId: string }[];
}

/** À passer à `select` pour relire ce que les règles d'un document utilisent. */
export const CHAMPS_DROITS_DOCUMENT = {
  commission: true,
  auteurId: true,
  statut: true,
  visibilite: true,
  supprimeLe: true,
  acces: { select: { compteId: true } },
} as const;

const surDocument = ({ commission, auteurId, acces }: DocumentDroits) => ({
  commission,
  auteurId,
  nommes: acces.map(({ compteId }) => compteId),
});

const REGLE_DE_VISIBILITE = {
  COMITE: "voirComite",
  COMMISSION: "voirCommission",
  RESTREINT: "voirRestreint",
} as const satisfies Record<VisibiliteDocument, keyof typeof REGLAGES>;

/**
 * Ouvre la modification et la corbeille, jamais la lecture : à combiner avec elle. L'auteur
 * doit encore pouvoir écrire dans l'espace (sorti de la commission, il ne le peut plus).
 */
function estSonBrouillon(profil: Profil, document: DocumentDroits): boolean {
  return (
    document.statut === "BROUILLON" &&
    document.auteurId === profil.id &&
    peutDeposer(profil, document)
  );
}

/** Selon la visibilité, corbeille non prise en compte. */
function voitSelonVisibilite(profil: Profil, document: DocumentDroits): boolean {
  return permis(profil, REGLE_DE_VISIBILITE[document.visibilite], surDocument(document));
}

/**
 * Voir la fiche et télécharger toutes les versions, anciennes comprises. À revérifier à
 * chaque téléchargement. Faux pour un document en corbeille.
 */
export function peutVoirDocument(profil: Profil, document: DocumentDroits): boolean {
  return document.supprimeLe === null && voitSelonVisibilite(profil, document);
}

/** Filtre Prisma équivalent à `voitSelonVisibilite`. */
function clausesDeVisibilite(profil: Profil) {
  const espaces = [null, ...IDS_COMMISSION];
  // Espaces où la visibilité suffit, puis ceux où il faut en plus être nommé.
  return VISIBILITES_DOCUMENT.flatMap((visibilite) => {
    const ou = (contexte: Omit<Contexte, "commission">, condition: object) =>
      espaces
        .filter((commission) =>
          permis(profil, REGLE_DE_VISIBILITE[visibilite], { commission, ...contexte }),
        )
        .map((commission) => ({ visibilite, commission, ...condition }));
    return [
      ...ou({}, {}),
      ...ou({ nommes: [profil.id] }, { acces: { some: { compteId: profil.id } } }),
    ];
  });
}

/** Filtre Prisma équivalent à `peutVoirDocument`, pour les listes et la recherche. */
export function filtreDocumentsVisibles(profil: Profil) {
  return { supprimeLe: null, OR: clausesDeVisibilite(profil) };
}

/** Titre, description, étiquettes. Un document archivé ne se modifie plus. */
export function peutModifierDocument(profil: Profil, document: DocumentDroits): boolean {
  if (!peutVoirDocument(profil, document)) return false;
  switch (document.statut) {
    case "BROUILLON":
      return (
        estSonBrouillon(profil, document) ||
        (document.commission === null
          ? permisEnGeneral(profil, "modifierBrouillonCommun")
          : permis(profil, "modifierBrouillon", surDocument(document)))
      );
    case "VALIDE":
      return permis(profil, "modifierValide", surDocument(document));
    case "ARCHIVE":
      return false;
  }
}

/** Déposer une nouvelle version, ou reprendre une ancienne comme version courante. */
export function peutAjouterVersion(profil: Profil, document: DocumentDroits): boolean {
  return peutModifierDocument(profil, document);
}

/** Valider, archiver ou repasser en brouillon. */
export function peutChangerStatutDocument(profil: Profil, document: DocumentDroits): boolean {
  return (
    peutVoirDocument(profil, document) && permis(profil, "changerStatut", surDocument(document))
  );
}

/** Changer la visibilité, ajouter ou retirer un compte nommément autorisé. */
export function peutChangerVisibilite(
  profil: Profil,
  document: DocumentDroits,
  nouvelle: VisibiliteDocument = document.visibilite,
): boolean {
  return (
    peutVoirDocument(profil, document) &&
    visibilitesPossibles(document.commission).includes(nouvelle) &&
    permis(profil, "changerVisibilite", surDocument(document))
  );
}

/**
 * Changer de dossier. Vers un autre espace, revoir aussi la visibilité : elle doit
 * figurer dans `visibilitesPossibles`, et COMMISSION désigne alors la nouvelle commission.
 */
export function peutDeplacerDocument(
  profil: Profil,
  document: DocumentDroits,
  vers: EspaceDroits,
): boolean {
  if (document.commission === vers.commission) return peutModifierDocument(profil, document);
  return (
    peutVoirDocument(profil, document) &&
    permis(profil, "sortirDeLEspace", surDocument(document)) &&
    peutDeposer(profil, vers)
  );
}

// --- Liens ---

/**
 * Lier un document à une activité, un compte rendu ou une dépense : il faut voir le
 * document et pouvoir joindre une pièce à la cible (donc jamais à un compte rendu validé
 * ni à une dépense validée, payée ou annulée). Ex. `peutLierDocument(profil, document, { activite })`.
 *
 * Le lien n'ouvre aucun droit. Depuis la cible, ne lister que les documents que le compte
 * voit ; depuis le document, que les cibles qu'il voit.
 */
export function peutLierDocument(
  profil: Profil,
  document: DocumentDroits,
  cible: ParentPieceDroits,
): boolean {
  return peutVoirDocument(profil, document) && peutJoindrePiece(profil, cible);
}

export function peutDelierDocument(
  profil: Profil,
  document: DocumentDroits,
  cible: ParentPieceDroits,
): boolean {
  return peutLierDocument(profil, document, cible);
}

// --- Corbeille ---

/** Restaurer écrit dans l'espace : l'auteur sorti de la commission ne le peut plus. */
function aLeDroitDeRestaurer(profil: Profil, contexte: Contexte): boolean {
  return permis(profil, "restaurerDocument", contexte) && peutDeposer(profil, contexte);
}

/** Mettre à la corbeille : réversible pendant `JOURS_CORBEILLE` jours. */
export function peutSupprimerDocument(profil: Profil, document: DocumentDroits): boolean {
  return (
    peutVoirDocument(profil, document) &&
    (estSonBrouillon(profil, document) ||
      permis(profil, "supprimerDocument", surDocument(document)))
  );
}

/** Dernier jour où un document en corbeille peut être restauré, « AAAA-MM-JJ ». */
export function finDeCorbeille(supprimeLe: Date): string {
  return ajouterJours(aujourdhui(supprimeLe), JOURS_CORBEILLE);
}

/** Voir un document dans la corbeille (titre et date, pas de téléchargement). */
export function peutVoirEnCorbeille(profil: Profil, document: DocumentDroits): boolean {
  return (
    document.supprimeLe !== null &&
    voitSelonVisibilite(profil, document) &&
    (aLeDroitDeRestaurer(profil, surDocument(document)) ||
      permis(profil, "purgerDocument", surDocument(document)))
  );
}

/** Filtre Prisma équivalent à `peutVoirEnCorbeille`. */
export function filtreCorbeille(profil: Profil) {
  const admis = (contexte: Contexte) =>
    aLeDroitDeRestaurer(profil, contexte) || permis(profil, "purgerDocument", contexte);
  const auteurId = profil.id;
  return {
    supprimeLe: { not: null },
    AND: [{ OR: clausesDeVisibilite(profil) }],
    OR: [null, ...IDS_COMMISSION].flatMap((commission) => {
      if (admis({ commission })) return [{ commission }];
      return admis({ commission, auteurId }) ? [{ commission, auteurId }] : [];
    }),
  };
}

export function peutRestaurerDocument(
  profil: Profil,
  document: DocumentDroits,
  jour: string = aujourdhui(),
): boolean {
  return (
    document.supprimeLe !== null &&
    jour <= finDeCorbeille(document.supprimeLe) &&
    voitSelonVisibilite(profil, document) &&
    aLeDroitDeRestaurer(profil, surDocument(document))
  );
}

/** Suppression définitive, fichiers compris : une fois `JOURS_AVANT_PURGE` jours écoulés. */
export function peutPurgerDocument(
  profil: Profil,
  document: DocumentDroits,
  jour: string = aujourdhui(),
): boolean {
  return (
    document.supprimeLe !== null &&
    (JOURS_AVANT_PURGE === 0 ||
      jour > ajouterJours(aujourdhui(document.supprimeLe), JOURS_AVANT_PURGE)) &&
    permis(profil, "purgerDocument", surDocument(document))
  );
}

// --- Journal ---

/** Journal d'un document. La liste des versions, elle, est ouverte à qui voit le document. */
export function peutVoirJournalDocument(profil: Profil, document: DocumentDroits): boolean {
  return (
    (peutVoirDocument(profil, document) || peutVoirEnCorbeille(profil, document)) &&
    permis(profil, "voirJournal", surDocument(document))
  );
}

/** Journal de tous les documents, y compris ceux qui ont été purgés. */
export function peutVoirJournalGeneral(profil: Profil): boolean {
  return permisEnGeneral(profil, "voirJournalGeneral");
}
