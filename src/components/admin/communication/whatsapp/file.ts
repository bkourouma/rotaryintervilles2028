// File d’envoi WhatsApp : ordre, reprise, progression, états. Module pur.
import { MESSAGES_CAMPAGNE } from "@/server/communication/campagnes/messages";
import type { DetailCampagne, LigneDestinataire } from "@/server/communication/campagnes/lectures";
import {
  LIBELLE_NUMERO_INJOIGNABLE,
  LIBELLES_MOTIF_ECART,
  NUMERO_INJOIGNABLE,
} from "@/server/communication/constantes";

import { accorder, formatDateHeure } from "../../format";
import { CHEMINS } from "../commun/chemins";

export const PAR_PAGE_FILE = 25;

/** Ancre de la liste : changer de page y ramène. */
export const ANCRE_FILE = "file";

/**
 * Adresse de l’écran. `personne` est l’identifiant technique de la ligne : au retour de
 * WhatsApp, une page rechargée montre la même personne, même si la file a bougé entre-temps.
 */
export function adresseEcran(
  campagneId: string,
  { personne, page, marque }: { personne?: string; page?: number; marque?: string } = {},
): string {
  const recherche = new URLSearchParams();
  if (personne) recherche.set("personne", personne);
  // Ligne qui vient d’être marquée : son nom est relu côté serveur à partir de cet identifiant.
  if (marque) recherche.set("marque", marque);
  // `page=1` reste écrit : sans page, la liste s’ouvre sur la personne affichée.
  if (page) recherche.set("page", String(page));
  const suite = recherche.toString();
  return `${CHEMINS.whatsapp(campagneId)}${suite ? `?${suite}` : ""}`;
}

type Identifiee = Pick<LigneDestinataire, "id">;

/** Personne qui suit dans la file ; après la dernière, on revient à la première. */
export function suivanteDans(file: readonly Identifiee[], id: string): string | null {
  const rang = file.findIndex((ligne) => ligne.id === id);
  const suivante = file[(rang + 1) % file.length];
  return suivante && suivante.id !== id ? suivante.id : null;
}

/**
 * Personne à proposer après une ligne sortie de la file : la première encore à envoyer qui
 * la suit dans la liste complète, sinon la première de la file.
 */
export function reprendreApres(
  toutes: readonly Pick<LigneDestinataire, "id" | "statut">[],
  id: string,
): string | null {
  const rang = toutes.findIndex((ligne) => ligne.id === id);
  const aEnvoyer = (ligne: { id: string; statut: string }) =>
    ligne.statut === "A_ENVOYER" && ligne.id !== id;
  return (toutes.slice(rang + 1).find(aEnvoyer) ?? toutes.find(aEnvoyer))?.id ?? null;
}

/** Lignes d’une page de la file. Sans page demandée : celle de la personne affichée. */
export function decouperFile<L extends Identifiee>(
  file: readonly L[],
  { page, personne }: { page?: number; personne?: string },
): { lignes: L[]; page: number; pages: number } {
  const pages = Math.ceil(file.length / PAR_PAGE_FILE);
  const rang = Math.max(0, file.findIndex((ligne) => ligne.id === personne));
  const voulue = page ?? Math.floor(rang / PAR_PAGE_FILE) + 1;
  const retenue = Math.min(Math.max(1, voulue), Math.max(1, pages));
  return {
    lignes: file.slice((retenue - 1) * PAR_PAGE_FILE, retenue * PAR_PAGE_FILE),
    page: retenue,
    pages,
  };
}

type Nombres = DetailCampagne["parStatut"];

/** Les personnes écartées ne comptent pas : aucun message ne doit leur parvenir. */
export function progressionDe({ MARQUE_ENVOYE: faits = 0, A_ENVOYER: restants = 0 }: Nombres) {
  const total = faits + restants;
  return {
    faits,
    total,
    phrase: `${accorder(faits, "message marqué comme envoyé", "messages marqués comme envoyés")} sur\u00A0${total}`,
  };
}

/** Phrase d’une ligne qui n’est plus à envoyer. */
export function raisonSortie({
  statut,
  motifEcart,
  envoyeLe,
  erreur,
}: Pick<LigneDestinataire, "statut" | "motifEcart" | "envoyeLe"> & { erreur?: string | null }): string {
  if (statut === "ECHEC" && erreur === NUMERO_INJOIGNABLE) return `${LIBELLE_NUMERO_INJOIGNABLE}.`;
  if (statut === "MARQUE_ENVOYE") {
    return envoyeLe
      ? `Ce message a déjà été marqué comme envoyé, le ${formatDateHeure(envoyeLe)}.`
      : "Ce message a déjà été marqué comme envoyé.";
  }
  if (statut === "ECARTE" && motifEcart) {
    // Les phrases du moteur, pour qu’une page rechargée dise la même chose qu’au refus.
    if (motifEcart === "DESABONNE" || motifEcart === "COMPTE_DESACTIVE") {
      return MESSAGES_CAMPAGNE[motifEcart];
    }
    // Une fois l’envoi lancé, seul un paiement qui n’est plus attendu donne ce motif.
    if (motifEcart === "DONNEE_MANQUANTE") return MESSAGES_CAMPAGNE.PAIEMENT_PLUS_ATTENDU;
    return `Personne écartée de cet envoi : ${LIBELLES_MOTIF_ECART[motifEcart]}.`;
  }
  return MESSAGES_CAMPAGNE.NON_A_ENVOYER;
}

export interface EtatFerme {
  titre: string;
  texte: string;
  /** Sinon, seul le retour à la fiche est proposé. */
  action?: { href: string; libelle: string };
}

type CampagneLue = Pick<
  DetailCampagne,
  "id" | "canal" | "modeWhatsApp" | "statut" | "planifieeLe" | "parStatut"
>;

/** Pourquoi il n’y a rien à envoyer d’ici, ou `null` si la file est ouverte. */
export function etatFerme(campagne: CampagneLue): EtatFerme | null {
  const {
    MARQUE_ENVOYE: envoyes = 0,
    ECARTE: ecartes = 0,
    ANNULE: annules = 0,
    // Par lien, seul un numéro signalé injoignable met une ligne en échec.
    ECHEC: injoignables = 0,
  } = campagne.parStatut;
  if (campagne.canal !== "WHATSAPP" || campagne.modeWhatsApp !== "LIEN") {
    return {
      titre: "Pas d’envoi par lien",
      texte: "Cet envoi ne passe pas par votre WhatsApp. Sa fiche montre où il en est.",
    };
  }
  const marques = accorder(
    envoyes,
    "message a été marqué comme envoyé",
    "messages ont été marqués comme envoyés",
  );
  switch (campagne.statut) {
    case "BROUILLON":
      return {
        titre: "Message pas encore lancé",
        texte: "Ce message est un brouillon. Les liens WhatsApp seront prêts après son lancement.",
        action: { href: CHEMINS.reprendre(campagne.id), libelle: "Reprendre le brouillon" },
      };
    case "PLANIFIEE":
      return {
        titre: "Envoi planifié",
        texte: campagne.planifieeLe
          ? `Les liens WhatsApp seront prêts après le lancement, prévu le ${formatDateHeure(campagne.planifieeLe)}. Revenez alors sur cette page pour envoyer les messages un par un.`
          : "Les liens WhatsApp seront prêts après le lancement.",
      };
    case "ANNULEE":
      return {
        titre: "Envoi annulé",
        texte: [
          "N’envoyez plus ce message.",
          envoyes > 0 ? `${marques} avant l’annulation.` : "",
          annules > 0
            ? `${accorder(annules, "message n’a pas été envoyé", "messages n’ont pas été envoyés")}.`
            : "",
        ]
          .filter(Boolean)
          .join(" "),
      };
    case "TERMINEE":
      return {
        titre: "Envoi terminé",
        texte: [
          "Il n’y a plus de message à envoyer.",
          envoyes > 0 ? `${marques}.` : "",
          injoignables > 0
            ? `${accorder(injoignables, "numéro injoignable", "numéros injoignables")} sur WhatsApp.`
            : "",
          ecartes > 0
            ? `${accorder(ecartes, "personne écartée", "personnes écartées")} : la fiche dit pourquoi.`
            : "",
        ]
          .filter(Boolean)
          .join(" "),
      };
    case "EN_COURS":
      return null;
  }
}
