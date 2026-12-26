// Contacts d'une entreprise. Au plus un contact principal par entreprise.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";
import { exiger } from "@/server/projet/droits";

import { peutGererSponsors, type ProfilSponsoring } from "../droits";
import type { AjoutContact, ModificationContact } from "../validation/entreprises";
import { exigerEntreprise, MESSAGES_ENTREPRISE } from "./commun";

async function exigerContact(tx: Prisma.TransactionClient, id: string) {
  const contact = await tx.contactSponsor.findUnique({ where: { id } });
  if (!contact) throw new ErreurMetier(MESSAGES_ENTREPRISE.CONTACT_INTROUVABLE, "contactId");
  return contact;
}

const retirerPrincipal = (tx: Prisma.TransactionClient, entrepriseId: string) =>
  tx.contactSponsor.updateMany({
    where: { entrepriseId, principal: true },
    data: { principal: false },
  });

export function ajouterContact(
  donnees: AjoutContact,
  profil: ProfilSponsoring,
): Promise<{ id: string }> {
  exiger(peutGererSponsors(profil));
  return db.$transaction(async (tx) => {
    await exigerEntreprise(tx, donnees.entrepriseId);
    if (donnees.principal) await retirerPrincipal(tx, donnees.entrepriseId);
    const { id } = await tx.contactSponsor.create({ data: donnees, select: { id: true } });
    await journaliser(
      { acteur: profil.id, action: "CONTACT_AJOUTE", cible: donnees.entrepriseId, details: id },
      tx,
    );
    return { id };
  });
}

export function modifierContact(
  { contactId, ...champs }: ModificationContact,
  profil: ProfilSponsoring,
): Promise<object> {
  exiger(peutGererSponsors(profil));
  return db.$transaction(async (tx) => {
    const { entrepriseId } = await exigerContact(tx, contactId);
    if (champs.principal) await retirerPrincipal(tx, entrepriseId);
    await tx.contactSponsor.update({ where: { id: contactId }, data: champs });
    await journaliser(
      { acteur: profil.id, action: "CONTACT_MODIFIE", cible: entrepriseId, details: contactId },
      tx,
    );
    return {};
  });
}

/** La conversion d'une demande qui a créé ce contact reste, sans lui. */
export function supprimerContact(contactId: string, profil: ProfilSponsoring): Promise<object> {
  exiger(peutGererSponsors(profil));
  return db.$transaction(async (tx) => {
    const { entrepriseId } = await exigerContact(tx, contactId);
    await tx.contactSponsor.delete({ where: { id: contactId } });
    await journaliser(
      { acteur: profil.id, action: "CONTACT_SUPPRIME", cible: entrepriseId, details: contactId },
      tx,
    );
    return {};
  });
}
