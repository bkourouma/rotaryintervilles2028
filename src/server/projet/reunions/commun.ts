// Relecture d'un compte rendu avec contrôle de visibilité, et messages du domaine.
import type { Prisma } from "@/generated/prisma/client";

import { exigerVisible, peutVoirCompteRendu } from "../droits";
import type { Profil } from "../profil";

export const MESSAGES_COMPTE_RENDU = {
  INTROUVABLE: "Compte rendu introuvable.",
  ACTION_INTROUVABLE: "Action introuvable.",
  VERROUILLE: "Ce compte rendu est validé\u00A0: repassez-le en brouillon pour le modifier.",
  DEJA_VALIDE: "Ce compte rendu est déjà validé.",
  DEJA_BROUILLON: "Ce compte rendu est déjà en brouillon.",
  PRESENT_INVALIDE: "Un des comptes présents est introuvable ou désactivé.",
  RESPONSABLE_INVALIDE: "Ce compte ne peut pas être chargé de cette action.",
  ACTION_CONVERTIE_RETIREE:
    "Une action déjà convertie en activité ne peut pas être retirée du compte rendu.",
  PIECES_JOINTES:
    "Des pièces jointes sont rattachées à ce compte rendu\u00A0: il ne peut pas être supprimé.",
  ACTIONS_CONVERTIES:
    "Des actions de ce compte rendu sont devenues des activités\u00A0: il ne peut pas être supprimé.",
  NON_VALIDE: "Validez le compte rendu avant de convertir une action en activité.",
  DEJA_CONVERTIE: "Cette action a déjà été convertie en activité.",
  COMMISSION_REQUISE: "Choisissez la commission de l’activité.",
} as const;

export async function compteRenduVisible(
  tx: Prisma.TransactionClient,
  profil: Profil,
  id: string,
) {
  return exigerVisible(
    await tx.compteRendu.findUnique({
      where: { id },
      select: { id: true, titre: true, date: true, commission: true, statut: true },
    }),
    (compteRendu) => peutVoirCompteRendu(profil, compteRendu),
    MESSAGES_COMPTE_RENDU.INTROUVABLE,
  );
}
