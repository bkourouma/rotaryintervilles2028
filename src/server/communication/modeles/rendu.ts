// Rendu d'un message : fonctions pures, sans base.
//
// Le texte reste du texte brut : aucun HTML n'est produit ni interprété. L'objet et les
// valeurs des variables tiennent sur une ligne : aucune injection d'en-tête d'e-mail.
import type { CanalMessage, CategorieMessage } from "../constantes";
import type { VariablesDestinataire } from "../types";
import { VARIABLES_MESSAGE, type VariableMessage } from "./variables";

export interface ContenuMessage {
  /** E-mail seulement. */
  objet: string | null;
  corps: string;
}

export interface OptionsRendu {
  canal: CanalMessage;
  categorie: CategorieMessage;
  /** Exigé pour une information, à laquelle il est ajouté d'office. */
  lienDesabonnement: string | null;
}

export type RenduMessage =
  | {
      ok: true;
      /** Sur une seule ligne. `null` pour WhatsApp. */
      objet: string | null;
      texte: string;
      /** Valeurs des variables du corps, dans l'ordre : paramètres d'un modèle Meta. */
      parametres: string[];
    }
  | { ok: false; manquantes: VariableMessage[] };

export const MENTION_DESABONNEMENT = "Pour ne plus recevoir nos messages d’information\u00A0:";

const VARIABLE = /\{\{([^{}]*)\}\}/g;

const connue = (nom: string): nom is VariableMessage =>
  (VARIABLES_MESSAGE as readonly string[]).includes(nom);

/** Noms entre doubles accolades absents de `VARIABLES_MESSAGE`, sans doublon. */
export function variablesInconnues(texte: string): string[] {
  const noms = Array.from(texte.matchAll(VARIABLE), ([, nom]) => nom.trim());
  return [...new Set(noms.filter((nom) => !connue(nom)))];
}

/** Variables connues du message, sans doublon ni le lien de désabonnement, créé au rendu. */
export function variablesUtilisees({ objet, corps }: ContenuMessage) {
  const noms = Array.from(`${objet ?? ""}\n${corps}`.matchAll(VARIABLE), ([, nom]) => nom.trim());
  return [...new Set(noms.filter(connue))].filter((nom) => nom !== "lienDesabonnement");
}

/** Une seule ligne : caractères de contrôle et séparateurs de ligne deviennent une espace. */
const surUneLigne = (valeur: string): string =>
  valeur.replace(/[\p{Cc}\u2028\u2029]+/gu, " ").replace(/ {2,}/g, " ").trim();

/** Corps : seuls les retours à la ligne et les tabulations subsistent. */
const nettoyerCorps = (corps: string): string =>
  corps
    .replace(/\r\n?|[\u2028\u2029]/g, "\n")
    .replace(/(?![\n\t])\p{Cc}/gu, "");

/** Message d'un destinataire, ou la liste des variables qui lui manquent. */
export function rendreMessage(
  contenu: ContenuMessage,
  variables: VariablesDestinataire,
  options: OptionsRendu,
): RenduMessage {
  const valeurs: Record<VariableMessage, string | null> = {
    ...variables,
    lienDesabonnement: options.lienDesabonnement,
  };
  const manquantes = new Set<VariableMessage>();

  /** UNE passe : une valeur qui contient `{{…}}` n'est pas réinterprétée. */
  const remplacer = (modele: string, utilisees: string[]) =>
    modele.replace(VARIABLE, (ecrit, brut: string) => {
      const nom = brut.trim();
      // Refusée à la validation ; laissée telle quelle si elle arrive jusqu'ici.
      if (!connue(nom)) return ecrit;
      const valeur = surUneLigne(valeurs[nom] ?? "");
      if (!valeur) manquantes.add(nom);
      utilisees.push(valeur);
      return valeur;
    });

  const email = options.canal === "EMAIL";
  const parametres: string[] = [];
  const objet = email ? surUneLigne(remplacer(contenu.objet ?? "", [])) : null;
  const corps = nettoyerCorps(contenu.corps);
  let texte = remplacer(corps, parametres);

  if (options.categorie === "INFORMATION") {
    const present = Array.from(corps.matchAll(VARIABLE)).some(
      ([, nom]) => nom.trim() === "lienDesabonnement",
    );
    const lien = surUneLigne(options.lienDesabonnement ?? "");
    if (!lien) manquantes.add("lienDesabonnement");
    if (!present && lien) texte = `${texte.trimEnd()}\n\n${MENTION_DESABONNEMENT} ${lien}`;
  }

  return manquantes.size
    ? { ok: false, manquantes: [...manquantes] }
    : { ok: true, objet, texte, parametres };
}
