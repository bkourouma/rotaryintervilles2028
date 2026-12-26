// Ce que les écrans « Envois » affichent : libellés, compteurs, filtres, commandes permises.
// Module pur. Les droits viennent du serveur : rien ici ne les recalcule autrement que par
// les fonctions de `@/server/communication/droits`.
import {
  CANAUX_MESSAGE,
  LIBELLES_CANAL_MESSAGE,
  LIBELLES_CATEGORIE_MESSAGE,
  LIBELLES_MODE_WHATSAPP,
  MOTIFS_ECART,
  LIBELLES_MOTIF_ECART,
  NUMERO_INJOIGNABLE,
  STATUTS_CAMPAGNE,
  STATUTS_DESTINATAIRE,
  TYPES_CIBLE,
  type CanalMessage,
  type CategorieMessage,
  type ModeWhatsApp,
  type MotifEcart,
  type StatutCampagne,
  type StatutDestinataire,
  type TypeCible,
} from "@/server/communication/constantes";
import {
  peutGererHabilitations,
  peutUtiliserModeles,
  peutVoirCampagne,
  peutVoirDesinscriptions,
  type Profil,
} from "@/server/communication/droits";
import {
  LIBELLES_DESTINATAIRES_INSCRITS,
  type CibleAudience,
} from "@/server/communication/validation/audiences";
import { nomCommission } from "@/server/projet/referentiel";
import {
  LIBELLES_CODE_FORMULE,
  LIBELLES_HEBERGEMENT,
  LIBELLES_JOUR_ARRIVEE,
  LIBELLES_QUALITE,
  LIBELLES_STATUT_DOSSIER,
  LIBELLES_TYPE_DOSSIER,
} from "@/server/validation/constantes";

import { accorder, apostrophes, formatDateHeure } from "../../format";
import { construireLien, lireChoix, type ParametresUrl } from "../../url";
import { CHEMINS } from "../commun/chemins";

type Nombres = Partial<Record<StatutDestinataire, number>>;

// --- Droits affichés ---

/** Commandes de l’accueil, selon le compte. */
export function commandesAccueil(profil: Profil) {
  return {
    // Qui peut lire les modèles peut écrire à au moins une cible.
    nouveau: peutUtiliserModeles(profil),
    desinscriptions: peutVoirDesinscriptions(profil),
    reglages: peutGererHabilitations(profil),
  };
}

/** Types de cible dont ce compte voit au moins l’historique : les seuls proposés au filtre. */
export function typesVisibles(profil: Profil): TypeCible[] {
  return TYPES_CIBLE.filter((typeCible) =>
    peutVoirCampagne(profil, {
      typeCible,
      commission: null,
      auteurId: "",
      statut: "TERMINEE",
    }),
  );
}

interface CampagneCommandes {
  statut: StatutCampagne;
  canal: CanalMessage;
  modeWhatsApp: ModeWhatsApp | null;
  parStatut: Nombres;
  statistiques: { total: number; issuesInconnues: number };
  droits: { gerer: boolean; exporter: boolean };
}

/** Commandes de la fiche. Aucune ne lance un envoi : le lancement est dans « Nouveau message ». */
export function commandesFiche(campagne: CampagneCommandes) {
  const { statut, parStatut, statistiques, droits } = campagne;
  const gerer = droits.gerer;
  const echecs = parStatut.ECHEC ?? 0;
  // Campagne non annulée : toute issue inconnue est une ligne en échec.
  const inconnues = Math.min(statistiques.issuesInconnues, echecs);
  return {
    reprendreBrouillon: gerer && statut === "BROUILLON",
    whatsapp: gerer && statut === "EN_COURS" && parLien(campagne),
    // Par lien, le moteur ne reprend rien : un numéro injoignable le reste.
    reprise:
      gerer && !parLien(campagne) && (statut === "EN_COURS" || statut === "TERMINEE") && echecs > 0
        ? { sures: echecs - inconnues, inconnues }
        : null,
    annuler: gerer && ["BROUILLON", "PLANIFIEE", "EN_COURS"].includes(statut),
    exporter: droits.exporter && statistiques.total > 0,
  };
}

// --- Canaux ---

export interface EtatCanal {
  nom: string;
  pret: boolean;
  texte: string;
}

export function etatCanaux({
  smtpConfigure,
  courrielPossible,
  whatsappAutomatique,
}: {
  smtpConfigure: boolean;
  courrielPossible: boolean;
  whatsappAutomatique: boolean;
}): EtatCanal[] {
  const courriel = smtpConfigure
    ? "Prêt à envoyer."
    : courrielPossible
      ? "Aucun compte d’envoi. Sur ce serveur de développement, les messages s’affichent dans la console : personne ne les reçoit."
      : "Aucun compte d’envoi : les e-mails restent en attente, et un nouvel envoi par e-mail est refusé.";
  return [
    { nom: "E-mail", pret: smtpConfigure, texte: courriel },
    {
      nom: "WhatsApp",
      pret: true,
      texte: whatsappAutomatique
        ? "Envoi automatique actif. L’envoi manuel par liens reste possible."
        : "Envoi manuel par liens, depuis votre WhatsApp.",
    },
  ];
}

// --- Filtres de l’adresse (valeurs fermées seulement) ---

export interface FiltresEnvois {
  statut?: StatutCampagne;
  canal?: CanalMessage;
  typeCible?: TypeCible;
}

export function lireFiltresEnvois(
  parametres: ParametresUrl,
  types: readonly TypeCible[] = TYPES_CIBLE,
): FiltresEnvois {
  return {
    statut: lireChoix(parametres, "statut", STATUTS_CAMPAGNE),
    canal: lireChoix(parametres, "canal", CANAUX_MESSAGE),
    typeCible: lireChoix(parametres, "type", types),
  };
}

export function lienEnvois({ statut, canal, typeCible }: FiltresEnvois, page = 1): string {
  return construireLien(CHEMINS.envois, { statut, canal, type: typeCible, page });
}

export interface FiltresDestinataires {
  statut?: StatutDestinataire;
  motif?: MotifEcart;
}

export function lireFiltresDestinataires(parametres: ParametresUrl): FiltresDestinataires {
  const statut = lireChoix(parametres, "statut", STATUTS_DESTINATAIRE);
  const motif = lireChoix(parametres, "motif", MOTIFS_ECART);
  // Un motif ne concerne que les lignes écartées.
  return { statut, motif: !statut || statut === "ECARTE" ? motif : undefined };
}

export function lienDestinataires(
  campagneId: string,
  { statut, motif }: FiltresDestinataires,
  page = 1,
): string {
  return `${construireLien(CHEMINS.campagne(campagneId), { statut, motif, page })}#destinataires`;
}

// --- Libellés ---

/** Cible en quelques mots, d’après les colonnes d’une liste. */
export function nomCible({
  typeCible,
  commission,
}: {
  typeCible: TypeCible;
  commission: string | null;
}): string {
  if (typeCible === "INSCRITS") return "Inscrits";
  if (typeCible === "CLUBS") return "Clubs inscrits";
  return commission ? `Commission ${nomCommission(commission)}` : "Comité";
}

export function nomCanal({
  canal,
  modeWhatsApp,
}: {
  canal: CanalMessage;
  modeWhatsApp: ModeWhatsApp | null;
}): string {
  if (canal === "EMAIL" || !modeWhatsApp) return LIBELLES_CANAL_MESSAGE[canal];
  const mode = LIBELLES_MODE_WHATSAPP[modeWhatsApp];
  return `WhatsApp, ${mode.charAt(0).toLowerCase()}${mode.slice(1)}`;
}

export const nomCategorie = (categorie: CategorieMessage): string =>
  apostrophes(LIBELLES_CATEGORIE_MESSAGE[categorie]);

export const EXPLICATIONS_CATEGORIE: Record<CategorieMessage, string> = {
  PRATIQUE: "Il part sans accord préalable, même aux contacts désabonnés.",
  INFORMATION: "Il part seulement à qui accepte de recevoir les informations.",
};

export const nomMotif = (motif: MotifEcart): string => apostrophes(LIBELLES_MOTIF_ECART[motif]);

export interface Critere {
  terme: string;
  valeur: string;
}

const enumerer = <T extends string>(valeurs: readonly T[], libelles: Record<T, string>) =>
  apostrophes(valeurs.map((valeur) => libelles[valeur]).join(", "));

/** Noms des filtres : les mêmes à la saisie (étape 2), à la vérification et sur la fiche. */
export const LIBELLES_FILTRE = {
  statutInscription: "Statut de l’inscription",
  statutCotisation: "Statut de la cotisation",
  typeDossier: "Type d’inscription",
  formules: "Formule",
  qualites: "Qualité",
  club: "Club",
  joursArrivee: "Jour d’arrivée",
  hebergements: "Hébergement",
  besoinNavette: "Besoin d’une navette",
  sortieAgroforesterie: "Sortie agroforesterie",
  apresMidiBogats: "Après-midi BOGATS",
} as const;

/** Cible et filtres en toutes lettres. Seuls les filtres posés sont dits. */
export function decrireCible(cible: CibleAudience): Critere[] {
  if (cible.type === "COMITE") {
    const qui =
      cible.selection === "COMMISSION"
        ? `Membres de la commission ${nomCommission(cible.commission)}`
        : cible.selection === "ROLE"
          ? cible.role === "ADMINISTRATEUR"
            ? "Administrateurs du comité"
            : "Membres du comité sans le rôle d’administrateur"
          : cible.selection === "RESPONSABLES"
            ? "Responsables de commission"
            : "Tout le comité";
    return [{ terme: "Destinataires", valeur: qui }];
  }

  const statuts = {
    terme:
      cible.type === "CLUBS" ? LIBELLES_FILTRE.statutCotisation : LIBELLES_FILTRE.statutInscription,
    valeur: cible.statuts.length
      ? enumerer(cible.statuts, LIBELLES_STATUT_DOSSIER)
      : "Tous, sauf les annulés",
  };
  if (cible.type === "CLUBS") return [{ terme: "Destinataires", valeur: "Clubs inscrits" }, statuts];

  const criteres: Critere[] = [
    {
      terme: "Destinataires",
      valeur: `Inscrits : ${LIBELLES_DESTINATAIRES_INSCRITS[cible.destinataires].toLowerCase()}`,
    },
    statuts,
  ];
  const ajouter = (terme: string, valeur: string) => {
    if (valeur) criteres.push({ terme, valeur });
  };
  if (cible.typeDossier) ajouter(LIBELLES_FILTRE.typeDossier, LIBELLES_TYPE_DOSSIER[cible.typeDossier]);
  ajouter(LIBELLES_FILTRE.formules, enumerer(cible.formules, LIBELLES_CODE_FORMULE));
  ajouter(LIBELLES_FILTRE.qualites, enumerer(cible.qualites, LIBELLES_QUALITE));
  if (cible.club) ajouter(LIBELLES_FILTRE.club, `nom contenant «\u00A0${cible.club}\u00A0»`);
  ajouter(LIBELLES_FILTRE.joursArrivee, enumerer(cible.joursArrivee, LIBELLES_JOUR_ARRIVEE));
  ajouter(LIBELLES_FILTRE.hebergements, enumerer(cible.hebergements, LIBELLES_HEBERGEMENT));
  const ouiNon = (terme: string, valeur: boolean | undefined) => {
    if (valeur !== undefined) ajouter(terme, valeur ? "Oui" : "Non");
  };
  ouiNon(LIBELLES_FILTRE.besoinNavette, cible.besoinNavette);
  ouiNon(LIBELLES_FILTRE.sortieAgroforesterie, cible.sortieAgroforesterie);
  ouiNon(LIBELLES_FILTRE.apresMidiBogats, cible.apresMidiBogats);
  return criteres;
}

// --- Compteurs, progression, dates ---

interface CampagneNombres {
  canal: CanalMessage;
  modeWhatsApp: ModeWhatsApp | null;
  parStatut: Nombres;
}

const parLien = ({ canal, modeWhatsApp }: Omit<CampagneNombres, "parStatut">) =>
  canal === "WHATSAPP" && modeWhatsApp === "LIEN";

export interface Compteur {
  statut: StatutDestinataire;
  libelle: string;
  nombre: number;
}

/** Vide tant qu’aucune ligne n’est préparée (brouillon, envoi planifié). */
export function compteurs(campagne: CampagneNombres): Compteur[] {
  const { parStatut } = campagne;
  if (Object.values(parStatut).every((nombre) => !nombre)) return [];
  const lien = parLien(campagne);
  // [statut, libellé, affiché même à zéro]
  const prevus: [StatutDestinataire, string, boolean][] = [
    ["A_ENVOYER", "À envoyer", lien],
    ["MARQUE_ENVOYE", "Marqués envoyés", lien],
    ["ENVOYE", "Envoyés", !lien],
    ["ECHEC", lien ? "Numéros injoignables" : "Échecs", !lien],
    ["EN_ATTENTE", "En attente", false],
    ["ECARTE", "Écartés", true],
    ["ANNULE", "Annulés", false],
  ];
  return prevus.flatMap(([statut, libelle, toujours]) => {
    const nombre = parStatut[statut] ?? 0;
    return toujours || nombre > 0 ? [{ statut, libelle, nombre }] : [];
  });
}

/** Jauge : messages partis sur ceux à envoyer (écartés exclus) ; `null` sans rien à envoyer. */
export function progression(campagne: CampagneNombres) {
  const { parStatut } = campagne;
  const total = STATUTS_DESTINATAIRE.reduce(
    (somme, statut) => somme + (statut === "ECARTE" ? 0 : (parStatut[statut] ?? 0)),
    0,
  );
  if (total === 0) return null;
  const faits = (parStatut.ENVOYE ?? 0) + (parStatut.MARQUE_ENVOYE ?? 0);
  const verbe = parLien(campagne)
    ? faits < 2
      ? "marqué envoyé"
      : "marqués envoyés"
    : faits < 2
      ? "envoyé"
      : "envoyés";
  return { faits, total, phrase: `${accorder(faits, "message")} ${verbe} sur ${total}` };
}

/** La date qui compte dans l’état actuel. */
export function dateParlante(campagne: {
  statut: StatutCampagne;
  createdAt: Date;
  planifieeLe: Date | null;
  lanceeLe: Date | null;
  termineeLe: Date | null;
  annuleeLe: Date | null;
}): string {
  const { statut, createdAt, planifieeLe, lanceeLe, termineeLe, annuleeLe } = campagne;
  const [verbe, date] = (
    {
      BROUILLON: ["Créé", createdAt],
      PLANIFIEE: ["Prévu", planifieeLe],
      EN_COURS: ["Lancé", lanceeLe],
      TERMINEE: ["Terminé", termineeLe],
      ANNULEE: ["Annulé", annuleeLe],
    } as const
  )[statut];
  return `${verbe} le ${formatDateHeure(date ?? createdAt)}`;
}

/** Erreur d’une ligne d’envoi, dite simplement. Le code technique n’est jamais affiché. */
export function decrireErreur(erreur: string | null): string | null {
  // Déjà dit par la marque de la ligne.
  if (!erreur || erreur === NUMERO_INJOIGNABLE) return null;
  if (erreur.startsWith("ISSUE_INCONNUE")) {
    return "Sort inconnu : le message est peut-être parti.";
  }
  // La ligne peut être en échec, en attente d’un nouvel essai ou annulée.
  return "La dernière tentative d’envoi a échoué.";
}
