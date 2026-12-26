// Ce que les écrans « Modèles » montrent. Module pur, importable côté formulaire. Le rendu et
// les droits sont ceux du moteur.
import { formatNombre } from "@/lib/format";
import {
  CANAUX_MESSAGE,
  type CanalMessage,
  type CategorieMessage,
} from "@/server/communication/constantes";
import {
  peutGererModeles,
  peutUtiliserModeles,
  type Profil,
} from "@/server/communication/droits";
import { rendreMessage, type RenduMessage } from "@/server/communication/modeles/rendu";
import type { Modele } from "@/server/communication/modeles/service";
import type { VariablesDestinataire } from "@/server/communication/types";

import { ciblesPermises } from "../nouveau/cibles";
import { passagesACompleter } from "../nouveau/message";

export type ContenuModele = Pick<Modele, "canal" | "categorie" | "objet" | "corps">;

/** Ce que le compte peut faire des modèles. `ecrire` : au moins une cible permise. */
export function droitsModeles(profil: Profil) {
  return {
    lire: peutUtiliserModeles(profil),
    gerer: peutGererModeles(profil),
    ecrire: ciblesPermises(profil).types.length > 0,
  };
}

/** Les modèles par canal, dans l’ordre reçu. Un canal sans modèle n’est pas rendu. */
export function parCanal<T extends { canal: CanalMessage }>(modeles: readonly T[]) {
  return CANAUX_MESSAGE.map((canal) => ({
    canal,
    modeles: modeles.filter((modele) => modele.canal === canal),
  })).filter((groupe) => groupe.modeles.length > 0);
}

/** Passages « [à compléter … » de l’objet (e-mail) et du texte. */
export const aCompleter = ({ canal, objet, corps }: Omit<ContenuModele, "categorie">) => [
  ...(canal === "EMAIL" ? passagesACompleter(objet ?? "") : []),
  ...passagesACompleter(corps),
];

/** « 1 250 caractères sur 4 000 » */
export const compteur = (longueur: number, maximum: number): string =>
  `${formatNombre(longueur)} ${longueur < 2 ? "caractère" : "caractères"} sur ${formatNombre(maximum)}`;

/** Valeurs de l’aperçu : manifestement fictives. */
export const EXEMPLE: VariablesDestinataire = {
  prenom: "Prénom-Exemple",
  nom: "NOM-EXEMPLE",
  reference: "REF-EXEMPLE",
  formule: "Formule d’exemple",
  montantDu: "0 FCFA (exemple)",
  statutPaiement: "En attente (exemple)",
  club: "Club Fictif d’Exemple",
  lienSuivi: "https://example.test/inscription/suivi",
};

export const NOM_EXEMPLE = `${EXEMPLE.prenom} ${EXEMPLE.nom}`;

export function apercuModele({ canal, categorie, objet, corps }: ContenuModele): RenduMessage {
  return rendreMessage({ objet, corps }, EXEMPLE, {
    canal,
    categorie,
    lienDesabonnement: "https://example.test/desabonnement",
  });
}

export interface SaisieModele {
  nom: string;
  canal: CanalMessage;
  categorie: CategorieMessage;
  objet: string;
  corps: string;
  modeleMetaNom: string;
  modeleMetaLangue: string;
}

/** Un nouveau modèle part en « information » : envoyé aux seules personnes qui l’acceptent. */
export const SAISIE_VIDE: SaisieModele = {
  nom: "",
  canal: "EMAIL",
  categorie: "INFORMATION",
  objet: "",
  corps: "",
  modeleMetaNom: "",
  modeleMetaLangue: "",
};

export const saisieDe = (modele: Modele): SaisieModele => ({
  nom: modele.nom,
  canal: modele.canal,
  categorie: modele.categorie,
  objet: modele.objet ?? "",
  corps: modele.corps,
  modeleMetaNom: modele.modeleMetaNom ?? "",
  modeleMetaLangue: modele.modeleMetaLangue ?? "",
});

/** Duplication : même contenu, nom à part, dans la limite des 100 caractères du moteur. */
export const saisieDeCopie = (modele: Modele): SaisieModele => ({
  ...saisieDe(modele),
  nom: `Copie de ${modele.nom}`.slice(0, 100).trim(),
});
