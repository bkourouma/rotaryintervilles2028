// Envois WhatsApp fictifs, écrits en base. À importer après les `helpers` du serveur, qui
// désignent la base d'essai.
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";

export async function campagneParLien(
  auteurId: string,
  surcharges: Partial<Prisma.CampagneUncheckedCreateInput> = {},
) {
  return db.campagne.create({
    data: {
      nom: "Envoi fictif",
      canal: "WHATSAPP",
      modeWhatsApp: "LIEN",
      categorie: "PRATIQUE",
      corps: "Bonjour {{prenom}} & bienvenue.",
      typeCible: "INSCRITS",
      filtres: { type: "INSCRITS" },
      statut: "EN_COURS",
      lanceeLe: new Date("2027-03-01T09:00:00Z"),
      auteurId,
      ...surcharges,
    },
  });
}

/** `n` personnes à qui écrire, « Personne 001 », « Personne 002 »… */
export async function personnes(
  campagneId: string,
  n: number,
  surcharges: Partial<Prisma.DestinataireCampagneCreateManyInput> = {},
  debut = 1,
) {
  const donnees = Array.from({ length: n }, (_, i) => {
    const numero = String(debut + i).padStart(3, "0");
    return {
      id: `${campagneId}-${numero}`,
      campagneId,
      cle: `+225070000${numero.padStart(4, "0")}`,
      nomAffiche: `Personne ${numero}`,
      telephone: `+225070000${numero.padStart(4, "0")}`,
      variables: { prenom: `Prénom${numero}` },
      statut: "A_ENVOYER" as const,
      ...surcharges,
    };
  });
  await db.destinataireCampagne.createMany({ data: donnees });
  return donnees.map(({ id }) => id);
}

export const desabonner = (telephone: string) =>
  db.contactCommunication.create({ data: { telephone, desabonneLe: new Date() } });
