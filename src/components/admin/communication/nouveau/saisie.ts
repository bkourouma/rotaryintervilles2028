// Saisie du parcours « Nouveau message » : champs du formulaire, et passage à la cible, au
// contenu et au brouillon attendus par le moteur. Module pur.
import type {
  CanalMessage,
  CategorieMessage,
  ModeWhatsApp,
  TypeCible,
} from "@/server/communication/constantes";
import type { CibleAudience } from "@/server/communication/validation/audiences";
import type { Erreurs } from "@/server/types";

import { formatDate } from "../../format";
import { utiliseMontantDu } from "./message";

/** Champs montrés à chaque étape. Ceux des autres étapes voyagent en champs cachés. */
export const CHAMPS_ETAPE = {
  1: ["canal", "mode", "categorie"],
  2: [
    "type",
    "inscrits-destinataires",
    "inscrits-statuts",
    "inscrits-typeDossier",
    "inscrits-formules",
    "inscrits-qualites",
    "inscrits-club",
    "inscrits-joursArrivee",
    "inscrits-hebergements",
    "inscrits-besoinNavette",
    "inscrits-sortieAgroforesterie",
    "inscrits-apresMidiBogats",
    "clubs-statuts",
    "comite-selection",
    "comite-commission",
    "comite-role",
  ],
  3: ["nom", "objet", "corps", "metaNom", "metaLangue"],
} as const;

/** `modeleRepris` : modèle d’où vient le texte (identifiant technique), caché à toutes les étapes. */
export type NomChamp =
  | (typeof CHAMPS_ETAPE)[keyof typeof CHAMPS_ETAPE][number]
  | "modeleRepris";
export const CHAMPS: readonly NomChamp[] = [...Object.values(CHAMPS_ETAPE).flat(), "modeleRepris"];

/** Valeurs envoyées par champ. Un champ absent n’a rien reçu : case décochée, texte vide. */
export type Saisie = Partial<Record<NomChamp, string[]>>;

const PREFIXES: Record<TypeCible, string> = {
  INSCRITS: "inscrits-",
  CLUBS: "clubs-",
  COMITE: "comite-",
};
/** Filtres à plusieurs valeurs ; les autres n’en ont qu’une. */
const LISTES = ["statuts", "formules", "qualites", "joursArrivee", "hebergements"];

const estType = (valeur: string | undefined): valeur is TypeCible =>
  valeur !== undefined && Object.hasOwn(PREFIXES, valeur);

const champsDuType = (type: TypeCible) =>
  CHAMPS.filter((champ) => champ.startsWith(PREFIXES[type]));

/** Première valeur d’un champ, ou `undefined`. */
export const premier = (saisie: Saisie, champ: NomChamp): string | undefined => saisie[champ]?.[0];

export function typeDeSaisie(saisie: Saisie): TypeCible | undefined {
  const type = premier(saisie, "type");
  return estType(type) ? type : undefined;
}

export function lireSaisie(formulaire: FormData): Saisie {
  const saisie: Saisie = {};
  for (const champ of CHAMPS) {
    const valeurs = formulaire
      .getAll(champ)
      .filter((valeur) => typeof valeur === "string")
      // Un formulaire envoie ses retours à la ligne en CR LF ; le message garde LF.
      .map((valeur) => valeur.replace(/\r\n?/g, "\n"))
      .filter((valeur) => valeur.trim() !== "");
    if (valeurs.length > 0) saisie[champ] = valeurs;
  }
  return saisie;
}

/**
 * Cible à soumettre au moteur, qui la valide. Seuls les filtres du type choisi sont lus : ceux
 * d’un autre type restent dans la saisie, sans effet. Rien n’est écrit pour un champ vide ou
 * une case décochée.
 */
export function cibleDeSaisie(saisie: Saisie): Record<string, unknown> {
  const type = premier(saisie, "type");
  if (!estType(type)) return { type };
  const selection = premier(saisie, "comite-selection");
  const cible: Record<string, unknown> = { type };
  for (const champ of champsDuType(type)) {
    const filtre = champ.slice(PREFIXES[type].length);
    if (filtre === "commission" && selection !== "COMMISSION") continue;
    if (filtre === "role" && selection !== "ROLE") continue;
    const valeurs = saisie[champ];
    if (valeurs) cible[filtre] = LISTES.includes(filtre) ? valeurs : valeurs[0];
  }
  return cible;
}

/** Contenu à soumettre aux aperçus. WhatsApp n’a pas d’objet. */
export function contenuDeSaisie(saisie: Saisie) {
  const canal = premier(saisie, "canal");
  return {
    canal,
    categorie: premier(saisie, "categorie"),
    objet: canal === "EMAIL" ? premier(saisie, "objet") : undefined,
    corps: premier(saisie, "corps"),
  };
}

/** Brouillon à enregistrer. Sans nom saisi : l’objet, à défaut la date. */
export function brouillonDeSaisie(saisie: Saisie, maintenant = new Date()) {
  const contenu = contenuDeSaisie(saisie);
  const whatsapp = contenu.canal === "WHATSAPP";
  return {
    ...contenu,
    nom:
      premier(saisie, "nom") ??
      contenu.objet?.slice(0, 120) ??
      `Message WhatsApp du ${formatDate(maintenant)}`,
    cible: cibleDeSaisie(saisie),
    modeWhatsApp: whatsapp ? premier(saisie, "mode") : undefined,
    modeleMetaNom: whatsapp ? premier(saisie, "metaNom") : undefined,
    modeleMetaLangue: whatsapp ? premier(saisie, "metaLangue") : undefined,
  };
}

interface Contenu {
  canal: CanalMessage;
  categorie: CategorieMessage;
  objet: string | null;
  corps: string;
  modeleMetaNom: string | null;
  modeleMetaLangue: string | null;
}

const seul = (valeur: string | null | undefined): string[] | undefined =>
  valeur ? [valeur] : undefined;

const textes = (contenu: Omit<Contenu, "canal" | "categorie">): Saisie => ({
  objet: seul(contenu.objet),
  corps: seul(contenu.corps),
  metaNom: seul(contenu.modeleMetaNom),
  metaLangue: seul(contenu.modeleMetaLangue),
});

/** Saisie d’un brouillon repris : redonne la même cible et le même contenu. */
export function saisieDeCampagne(
  campagne: Contenu & { nom: string; modeWhatsApp: ModeWhatsApp | null; cible: CibleAudience },
): Saisie {
  const { type, ...filtres } = campagne.cible;
  const saisie: Saisie = {
    canal: [campagne.canal],
    mode: seul(campagne.modeWhatsApp),
    categorie: [campagne.categorie],
    nom: [campagne.nom],
    type: [type],
    ...textes(campagne),
  };
  for (const [filtre, valeur] of Object.entries(filtres)) {
    if (valeur === undefined) continue;
    const valeurs = (Array.isArray(valeur) ? valeur : [valeur]).map(String);
    if (valeurs.length > 0) saisie[`${PREFIXES[type]}${filtre}` as NomChamp] = valeurs;
  }
  return saisie;
}

/** Ce que la catégorie du modèle change à l’envoi, à dire à l’auteur. */
export type EffetCategorie = "devient-information" | "reste-information";

/**
 * Reprend le texte d’un modèle. Un modèle d’information fait passer l’envoi en « information » ;
 * un modèle pratique n’élargit jamais un envoi d’information. Un modèle qui réclame le montant
 * dû limite la cible aux inscriptions en attente de paiement (`limite`). L’écran doit le dire.
 */
export function appliquerModele(
  saisie: Saisie,
  modele: Contenu & { nom: string; id?: string },
): { saisie: Saisie; limite: boolean; effet?: EffetCategorie } {
  const limite = utiliseMontantDu(`${modele.objet ?? ""}\n${modele.corps}`);
  const choisie = premier(saisie, "categorie");
  const information = modele.categorie === "INFORMATION";
  return {
    limite,
    effet:
      information && choisie === "PRATIQUE"
        ? "devient-information"
        : !information && choisie === "INFORMATION"
          ? "reste-information"
          : undefined,
    saisie: {
      ...saisie,
      ...textes(modele),
      ...(information && { categorie: ["INFORMATION"] }),
      ...(modele.id && { modeleRepris: [modele.id] }),
      nom: saisie.nom ?? [modele.nom],
      ...(limite && {
        "inscrits-statuts": ["EN_ATTENTE_PAIEMENT"],
        "clubs-statuts": ["EN_ATTENTE_PAIEMENT"],
      }),
    },
  };
}

/** Départ d’un modèle : son canal et sa catégorie sont proposés à la première étape. */
export function saisieDeModele(modele: Contenu & { nom: string; id?: string }) {
  return appliquerModele({ canal: [modele.canal], categorie: [modele.categorie] }, modele);
}

const CHAMPS_MOTEUR: Record<string, NomChamp> = {
  "cible.type": "type",
  modeWhatsApp: "mode",
  modeleMetaNom: "metaNom",
  modeleMetaLangue: "metaLangue",
};

/** Erreurs du moteur, rangées sous les champs du formulaire. */
export function erreursDeSaisie(erreurs: Erreurs, saisie: Saisie): Erreurs {
  const type = typeDeSaisie(saisie);
  const rangees: Erreurs = {};
  for (const [cle, messages] of Object.entries(erreurs)) {
    const filtre = /^cible\.([A-Za-z]+)/.exec(cle)?.[1];
    const champ =
      CHAMPS_MOTEUR[cle] ?? (filtre && type ? `${PREFIXES[type]}${filtre}` : cle);
    (rangees[champ] ??= []).push(...messages);
  }
  return rangees;
}
