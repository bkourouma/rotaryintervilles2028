// Ce que partagent les services des entreprises.
import type { Prisma } from "@/generated/prisma/client";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { chargerProfil } from "@/server/projet/profil";

import { peutEtreCharge, versProfilSponsoring } from "../droits";

export const MESSAGES_ENTREPRISE = {
  INTROUVABLE: "Entreprise introuvable.",
  CONTACT_INTROUVABLE: "Contact introuvable.",
  DOUBLON: "Une entreprise portant ce nom existe déjà.",
  PORTEUR_REFUSE: "Choisissez un compte actif ayant accès au module des sponsors.",
  DEMANDE_INTROUVABLE: "Demande introuvable.",
  DEMANDE_DEJA_CONVERTIE: "Cette demande a déjà été convertie.",
  DOUBLON_CONVERSION:
    "Une entreprise portant ce nom existe déjà\u00A0: choisissez-la pour y rattacher la demande.",
  NOM_INEXPLOITABLE:
    "Le nom de l’organisation ne permet pas de créer une entreprise\u00A0: créez-la puis rattachez la demande.",
  COMPTE_INTROUVABLE: "Compte introuvable.",
  COMPTE_DESACTIVE: "Ce compte est désactivé.",
} as const;

export async function exigerEntreprise(tx: Prisma.TransactionClient, id: string) {
  const entreprise = await tx.entreprise.findUnique({ where: { id } });
  if (!entreprise) throw new ErreurMetier(MESSAGES_ENTREPRISE.INTROUVABLE, "entrepriseId");
  return entreprise;
}

/** Un porteur est un compte actif qui a accès au module. */
export async function exigerPorteur(tx: Prisma.TransactionClient, id: string): Promise<void> {
  const cible = await chargerProfil(id, tx);
  if (!cible || !peutEtreCharge(versProfilSponsoring(cible))) {
    throw new ErreurMetier(MESSAGES_ENTREPRISE.PORTEUR_REFUSE, "porteurId");
  }
}
