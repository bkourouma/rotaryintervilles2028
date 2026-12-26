// Texte d’un message : variables qui ont un sens pour la cible, passages à compléter, et ce
// qu’il faut dire à l’auteur avant l’envoi. Module pur.
import type { CategorieMessage, TypeCible } from "@/server/communication/constantes";
import { variablesUtilisees } from "@/server/communication/modeles/rendu";
import {
  LIBELLES_VARIABLE_MESSAGE,
  VARIABLES_MESSAGE,
  type VariableMessage,
} from "@/server/communication/modeles/variables";

import { apostrophes } from "../../format";

const DU_COMITE: readonly VariableMessage[] = ["prenom", "nom", "lienDesabonnement"];

function existePour(variable: VariableMessage, type: TypeCible): boolean {
  if (type === "COMITE") return DU_COMITE.includes(variable);
  return !(type === "CLUBS" && variable === "formule");
}

/** Variables à proposer : les autres écarteraient tous les destinataires, ou sont refusées. */
export function variablesProposees(
  type: TypeCible,
  categorie: CategorieMessage,
): VariableMessage[] {
  return VARIABLES_MESSAGE.filter(
    (variable) =>
      existePour(variable, type) &&
      (variable !== "lienDesabonnement" || categorie === "INFORMATION"),
  );
}

export const nomVariable = (variable: VariableMessage): string =>
  apostrophes(LIBELLES_VARIABLE_MESSAGE[variable]);

const lesVariables = (texte: string) => variablesUtilisees({ objet: null, corps: texte });

export const utiliseMontantDu = (texte: string): boolean =>
  lesVariables(texte).includes("montantDu");

/** Variables du texte qui n’ont aucune valeur pour cette cible. */
export const variablesSansValeur = (texte: string, type: TypeCible): VariableMessage[] =>
  lesVariables(texte).filter((variable) => !existePour(variable, type));

/** Passages « [à compléter … » : même repérage que le contrôle du moteur, qui bloque l’envoi. */
export function passagesACompleter(texte: string): string[] {
  const passages = (texte.match(/\[[^[\]]*\]?/g) ?? []).filter((passage) =>
    /^\[\s*a\s+completer/.test(
      passage
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .toLowerCase(),
    ),
  );
  // Un crochet jamais refermé court jusqu’à la fin du texte : sa première ligne suffit.
  return passages.map((passage) => passage.split("\n")[0].slice(0, 120));
}

export const phrasePassages = (passages: readonly string[]): string =>
  `À compléter avant l’envoi : ${passages.join(", ")}.`;

/** Ce que l’auteur doit savoir de son texte, avant l’aperçu. */
export function remarques(
  texte: string,
  type: TypeCible,
  statuts: readonly string[] = [],
): string[] {
  const dites: string[] = [];
  const passages = passagesACompleter(texte);
  if (passages.length > 0) dites.push(phrasePassages(passages));
  const sansValeur = variablesSansValeur(texte, type);
  if (sansValeur.length > 0) {
    dites.push(
      `Sans valeur pour cette cible : ${sansValeur
        .map((variable) => nomVariable(variable).toLowerCase())
        .join(", ")}. Personne ne recevrait ce message.`,
    );
  } else if (
    utiliseMontantDu(texte) &&
    !(statuts.length === 1 && statuts[0] === "EN_ATTENTE_PAIEMENT")
  ) {
    dites.push(
      "Le montant dû n’existe que pour une inscription en attente de paiement : les autres seront écartées.",
    );
  }
  return dites;
}
