// Phrases du parcours : écarts, confirmation, changement depuis l’affichage. Module pur. Les
// nombres sont ceux du moteur : rien n’est additionné ici.
import {
  MOTIFS_ECART,
  type CanalMessage,
  type CategorieMessage,
  type ModeWhatsApp,
  type MotifEcart,
} from "@/server/communication/constantes";
import type { CibleAudience } from "@/server/communication/validation/audiences";

import { accorder } from "../../format";
import { decrireCible } from "../envois/affichage";

export const ETAPES = ["Canal", "Destinataires", "Message", "Vérification"] as const;

export const PRATIQUE_SANS_ACCORD =
  "Un message pratique part sans accord et malgré un désabonnement. Réservez-le à ce que la personne doit savoir : inscription, paiement, arrivée, réunion.";

/** Un brouillon enregistré en information ne change plus de catégorie. */
export const INFORMATION_ENREGISTREE =
  "Ce message est un message d’information. Pour un message pratique, écrivez un nouveau message.";

const ecart = (motif: MotifEcart, nombre: number, canal: CanalMessage): string => {
  const contact = canal === "EMAIL" ? "adresse e-mail" : "numéro";
  switch (motif) {
    case "SANS_ACCORD":
      return `${nombre} sans accord`;
    case "DESABONNE":
      return accorder(nombre, "désabonné");
    case "CONTACT_MANQUANT":
      return `${nombre} sans ${contact}`;
    case "CONTACT_INVALIDE":
      return `${nombre} avec ${canal === "EMAIL" ? "une adresse e-mail" : "un numéro"} invalide`;
    case "DOUBLON":
      return `${nombre} en double (même ${contact})`;
    case "DONNEE_MANQUANTE":
      return `${nombre} sans une donnée du message`;
    case "COMPTE_DESACTIVE":
      return `${nombre} au compte désactivé`;
  }
};

/** « 12 sans accord », « 3 désabonnés »… Les motifs à zéro ne sont pas dits. */
export function phrasesEcarts(
  parMotif: Record<MotifEcart, number>,
  canal: CanalMessage,
): string[] {
  return MOTIFS_ECART.filter((motif) => parMotif[motif] > 0).map((motif) =>
    ecart(motif, parMotif[motif], canal),
  );
}

/** Cible et filtres en une phrase, pour la confirmation. */
export const phraseCible = (cible: CibleAudience): string =>
  decrireCible(cible)
    .map(({ terme, valeur }, rang) =>
      rang === 0 ? valeur : `${terme.charAt(0).toLowerCase()}${terme.slice(1)} : ${valeur.replace(/^Tous\b/, "tous")}`,
    )
    .join(" ; ");

interface Envoi {
  canal: CanalMessage;
  modeWhatsApp: ModeWhatsApp | null;
  categorie: CategorieMessage;
  cible: CibleAudience;
}

export const parLien = ({ canal, modeWhatsApp }: Pick<Envoi, "canal" | "modeWhatsApp">) =>
  canal === "WHATSAPP" && modeWhatsApp !== "API";

/** Second temps de l’envoi : combien, qui, et ce qui va se passer. */
export function phrasesConfirmation(
  envoi: Envoi,
  nombre: number,
  moment: "maintenant" | "planifie",
): string[] {
  const lien = parLien(envoi);
  const planifie = moment === "planifie";
  const destinataires = accorder(nombre, "destinataire");
  const verbe = nombre < 2 ? "va" : "vont";
  const phrases = [
    lien
      ? `${accorder(nombre, "lien WhatsApp", "liens WhatsApp")} ${verbe} être ${
          nombre < 2 ? "préparé" : "préparés"
        }, un par destinataire. Rien ne part tout seul : vous ouvrirez chaque lien et enverrez le message vous-même.`
      : planifie
        ? `${destinataires} aujourd’hui. Ce nombre sera recalculé au moment de l’envoi.`
        : `${destinataires} ${verbe} recevoir ce message ${
            envoi.canal === "EMAIL" ? "par e-mail" : "par WhatsApp"
          }. Un message parti ne se rattrape pas.`,
    `Qui le reçoit : ${phraseCible(envoi.cible)}.`,
  ];
  if (lien && planifie) phrases.push("Le nombre sera recalculé au jour et à l’heure choisis.");
  if (envoi.categorie === "PRATIQUE") {
    phrases.push("Message pratique : il part sans accord et malgré un désabonnement.");
  }
  if (planifie) {
    phrases.push(
      "Un envoi planifié dépend du planificateur du site : s’il est arrêté, rien ne part à l’heure dite. Vous pourrez annuler l’envoi d’ici là.",
    );
  } else if (!lien) {
    phrases.push(
      "Les premiers messages partent tout de suite ; s’il en reste, ils suivent par lots, au passage du planificateur du site.",
    );
  }
  return phrases;
}

/** Refus de lancer : ce qui a été confirmé n’est plus ce qui partirait. */
export function phraseChangement(affiche: number | null, actuel: number): string {
  const suite = "Rien n’est parti. Relisez la vérification à jour, puis confirmez de nouveau.";
  return affiche !== null && affiche !== actuel
    ? `Le nombre de destinataires a changé : ${affiche} à l’affichage, ${actuel} maintenant. ${suite}`
    : `Les destinataires ou le message ont changé depuis l’affichage (${accorder(actuel, "destinataire")} maintenant). ${suite}`;
}

/**
 * Jour et heure saisis, à l’heure de Daloa, ou `null` s’ils n’existent pas. Abidjan est à
 * l’heure universelle toute l’année : la saisie se lit donc en UTC.
 */
export function lireMoment(jour: string, heure: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(jour) || !/^\d{2}:\d{2}(:\d{2})?$/.test(heure)) return null;
  const date = new Date(`${jour}T${heure.slice(0, 5)}:00Z`);
  // « 31 février » devient le 3 mars : la date relue doit être celle saisie.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(jour) ? date : null;
}
