// Logique d’affichage des pièces jointes. Module pur, utilisable dans le navigateur.
import {
  extensionAdmise,
  messageTropGros,
  TAILLE_MAX_PIECE_JOINTE,
} from "@/server/projet/stockage/types";

import { apostrophes } from "../../format";

export type ParentPieces = { activiteId: string } | { compteRenduId: string };

/** Annoncé avant l’envoi ; la liste suit `TYPES_FICHIER`. */
export const AIDE_FICHIER = `Un fichier à la fois, ${TAILLE_MAX_PIECE_JOINTE / 1024 / 1024}\u00A0Mo au plus\u00A0: PDF, image (JPEG, PNG, WebP), Word, Excel, PowerPoint (.docx, .xlsx, .pptx), OpenDocument, texte ou CSV.`;

/** « 312 Ko », « 2,4 Mo » */
export function tailleLisible(octets: number): string {
  if (octets < 1024) return `${octets}\u00A0octets`;
  const ko = Math.round(octets / 1024);
  if (ko < 1024) return `${ko}\u00A0Ko`;
  return `${(octets / 1024 / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}\u00A0Mo`;
}

export function urlEnvoi(parent: ParentPieces): string {
  return `/api/projet/pieces-jointes?${new URLSearchParams(parent)}`;
}

/** Contrôle avant envoi (le serveur vérifie aussi le contenu). `null` : on peut envoyer. */
export function refusFichier(fichier: { name: string; size: number } | undefined): string | null {
  if (!fichier) return "Choisissez un fichier.";
  if (!extensionAdmise(fichier.name)) return "Ce type de fichier n’est pas accepté.";
  if (fichier.size === 0) return "Ce fichier est vide.";
  if (fichier.size > TAILLE_MAX_PIECE_JOINTE) {
    return messageTropGros(TAILLE_MAX_PIECE_JOINTE);
  }
  return null;
}

const PAR_STATUT: Record<number, string> = {
  400: "L’envoi n’est pas valide. Actualisez la page, puis réessayez.",
  401: "Votre session a expiré. Reconnectez-vous, puis recommencez.",
  403: "Vous n’avez pas le droit d’ajouter ce fichier.",
  404: "L’élément auquel joindre ce fichier est introuvable.",
  413: messageTropGros(TAILLE_MAX_PIECE_JOINTE),
  415: "Ce type de fichier n’est pas accepté, ou son contenu ne correspond pas à son nom.",
};

/** Message d’un envoi refusé : celui du serveur, sinon selon le code de réponse. */
export function messageEnvoi(statut: number, corps: unknown): string {
  const erreurs = (corps as { erreurs?: Record<string, string[]> } | null)?.erreurs;
  const recu = erreurs && Object.values(erreurs)[0]?.[0];
  // La session a son propre message : « Accès refusé. » ne dit pas quoi faire.
  if (recu && statut !== 401) return apostrophes(recu);
  return PAR_STATUT[statut] ?? "Le fichier n’a pas été ajouté. Réessayez dans quelques instants.";
}
