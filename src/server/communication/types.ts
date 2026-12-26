// Contrats entre les parties du module : audiences, modèles, campagnes et canaux.
import type { CanalMessage, CategorieMessage, MotifEcart } from "./constantes";
import type { VariableMessage } from "./modeles/variables";

export type {
  CibleAudience,
  CibleClubs,
  CibleComite,
  CibleInscrits,
} from "./validation/audiences";

/**
 * Valeurs d'un destinataire, prêtes à afficher (ex. `montantDu` : « 70 000 FCFA »). `null` :
 * sans objet pour lui (un membre du comité n'a pas de référence). Un message qui utilise une
 * variable absente n'est pas envoyé : la ligne est écartée, DONNEE_MANQUANTE.
 *
 * Le lien de désabonnement n'y figure pas : il est ajouté au rendu.
 */
export type VariablesDestinataire = Record<
  Exclude<VariableMessage, "lienDesabonnement">,
  string | null
>;

export interface OptionsAudience {
  canal: CanalMessage;
  categorie: CategorieMessage;
  /**
   * Variables du message (`variablesUtilisees`). Une fiche à qui l'une manque est écartée
   * sans prendre la place d'une autre fiche du même contact. Absent : non contrôlé.
   */
  requises?: (keyof VariablesDestinataire)[];
}

export interface DestinataireCalcule {
  /** Adresse normalisée (EMAIL) ou numéro E.164 (WHATSAPP). Unique dans l'audience. */
  cle: string;
  /** Fiche retenue, sous la forme de `DestinataireEcarte.cle`. */
  source: string;
  nomAffiche: string;
  /** Normalisé. Toujours renseigné pour EMAIL. */
  email: string | null;
  /** E.164 (`+…`). Toujours renseigné pour WHATSAPP. */
  telephone: string | null;
  variables: VariablesDestinataire;
}

export interface DestinataireEcarte {
  /**
   * Identifie la source, jamais l'adresse, que porte déjà la ligne retenue d'un doublon :
   * « participant:<id> », « payeur:<id du dossier> », « club:<id> », « compte:<id> ».
   */
  cle: string;
  nomAffiche: string;
  /** Tels qu'enregistrés, même invalides. */
  email: string | null;
  telephone: string | null;
  variables: VariablesDestinataire;
  /**
   * Le premier qui s'applique, dans l'ordre de `MOTIFS_ECART`. DESABONNE suit l'adresse ET
   * le numéro de la fiche, quel que soit le canal. DONNEE_MANQUANTE : voir
   * `OptionsAudience.requises`.
   */
  motif: MotifEcart;
}

export interface ResultatAudience {
  destinataires: DestinataireCalcule[];
  ecartes: DestinataireEcarte[];
}
