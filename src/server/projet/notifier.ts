// Création des notifications dans l'application. Seul endroit qui en écrit.
//
// Les textes sont composés ici, à partir de l'événement : l'appelant ne fournit pas de
// phrase, et aucun champ ne permet de transmettre un montant.
//
// Ce module ne vérifie aucun droit : l'appelant choisit des destinataires qui voient
// l'objet (`listerProfils` filtré par une règle de `droits.ts`).
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";

import type { TypeNotification } from "./constantes";
import { formaterJour } from "./dates";
import { nomCommission } from "./referentiel";

interface ActiviteNotifiee {
  id: string;
  titre: string;
}

export type Evenement =
  | { type: "ACTIVITE_ATTRIBUEE"; activite: ActiviteNotifiee }
  /** `rappel` distingue les deux avertissements d'une même échéance (« AAAA-MM-JJ »). */
  | {
      type: "ECHEANCE_PROCHE";
      activite: ActiviteNotifiee & { echeance: string };
      rappel: "SEPT_JOURS" | "DEMAIN";
    }
  | { type: "ACTIVITE_EN_RETARD"; activite: ActiviteNotifiee & { echeance: string } }
  | {
      type: "MENTION";
      commentaire: { id: string };
      activite: ActiviteNotifiee;
      auteurNom: string;
    }
  | { type: "DECISION_REUNION"; compteRendu: { id: string; titre: string; date: string } }
  /**
   * Ni libellé ni montant : le détail se lit sur la fiche, qui vérifie les droits.
   * `secondeApres` : identifiant de la première approbation, quand la seconde est attendue.
   */
  | {
      type: "DEPENSE_A_VALIDER";
      depense: { id: string };
      commission: string;
      secondeApres?: string;
    };

interface Contenu {
  texte: string;
  cible: {
    activiteId?: string;
    commentaireId?: string;
    compteRenduId?: string;
    depenseId?: string;
  };
  /** Présente : annoncé une seule fois, même après lecture. */
  cle?: string;
}

function composer(evenement: Evenement): Contenu {
  switch (evenement.type) {
    case "ACTIVITE_ATTRIBUEE": {
      const { id, titre } = evenement.activite;
      return { texte: `L’activité «\u00A0${titre}\u00A0» vous est attribuée.`, cible: { activiteId: id } };
    }
    case "ECHEANCE_PROCHE": {
      const { id, titre, echeance } = evenement.activite;
      return {
        texte: `L’échéance de l’activité «\u00A0${titre}\u00A0» approche\u00A0: ${formaterJour(echeance)}.`,
        cible: { activiteId: id },
        cle: `ECHEANCE_PROCHE:${id}:${echeance}:${evenement.rappel}`,
      };
    }
    case "ACTIVITE_EN_RETARD": {
      const { id, titre, echeance } = evenement.activite;
      return {
        texte: `L’activité «\u00A0${titre}\u00A0» est en retard\u00A0: son échéance était le ${formaterJour(echeance)}.`,
        cible: { activiteId: id },
        cle: `ACTIVITE_EN_RETARD:${id}:${echeance}`,
      };
    }
    case "MENTION": {
      const { commentaire, activite, auteurNom } = evenement;
      return {
        texte: `${auteurNom} vous a mentionné dans un commentaire de l’activité «\u00A0${activite.titre}\u00A0».`,
        cible: { activiteId: activite.id, commentaireId: commentaire.id },
        cle: `MENTION:${commentaire.id}`,
      };
    }
    case "DECISION_REUNION": {
      const { id, titre, date } = evenement.compteRendu;
      return {
        texte: `Le compte rendu «\u00A0${titre}\u00A0» du ${formaterJour(date)} est validé\u00A0: consultez les décisions prises.`,
        cible: { compteRenduId: id },
      };
    }
    case "DEPENSE_A_VALIDER": {
      const { depense, commission, secondeApres } = evenement;
      const attendu = secondeApres ? "seconde approbation" : "validation";
      return {
        texte: `Une dépense de la commission ${nomCommission(commission)} attend votre ${attendu}.`,
        cible: { depenseId: depense.id },
        // Annoncée même si l'avis de saisie n'a pas encore été lu.
        cle: secondeApres && `DEPENSE_SECONDE_APPROBATION:${secondeApres}`,
      };
    }
  }
}

export interface OptionsNotifier {
  /** Identifiants des comptes ; doublons et comptes désactivés sont écartés. */
  destinataires: readonly (string | null | undefined)[];
  /** Compte à l'origine de l'événement : il n'est jamais prévenu de sa propre action. */
  acteurId?: string;
}

type Client = Pick<Prisma.TransactionClient, "compteComite" | "notification">;

async function ecrire(
  tx: Client,
  evenement: Evenement,
  { destinataires, acteurId }: OptionsNotifier,
): Promise<string[]> {
  const ids = [...new Set(destinataires)].filter(
    (id): id is string => Boolean(id) && id !== acteurId,
  );
  if (ids.length === 0) return [];

  const { texte, cible, cle } = composer(evenement);
  const type: TypeNotification = evenement.type;
  const [actifs, existantes] = [
    await tx.compteComite.findMany({
      where: { id: { in: ids }, actif: true },
      select: { id: true },
    }),
    await tx.notification.findMany({
      // Sans clé, une nouvelle annonce n'est utile que si la précédente a été lue.
      where: { compteId: { in: ids }, ...(cle ? { cle } : { type, ...cible, lueLe: null }) },
      select: { compteId: true },
    }),
  ];
  const dejaPrevenus = new Set(existantes.map(({ compteId }) => compteId));
  const nouveaux = actifs.map(({ id }) => id).filter((id) => !dejaPrevenus.has(id));
  if (nouveaux.length > 0) {
    await tx.notification.createMany({
      data: nouveaux.map((compteId) => ({ compteId, type, texte, cle, ...cible })),
    });
  }
  return nouveaux;
}

/**
 * Prévient des comptes d'un événement, sans doublon. Renvoie les comptes réellement
 * prévenus. Dans une transaction, passer `tx` : la notification est alors validée ou
 * annulée avec le reste. Sans `tx`, une transaction est ouverte.
 *
 *   await notifier(
 *     { type: "ACTIVITE_ATTRIBUEE", activite },
 *     { destinataires: [responsableId], acteurId: profil.id },
 *     tx,
 *   );
 */
export function notifier(
  evenement: Evenement,
  options: OptionsNotifier,
  tx?: Client,
): Promise<string[]> {
  if (tx) return ecrire(tx, evenement, options);
  return db.$transaction((transaction) => ecrire(transaction, evenement, options));
}
