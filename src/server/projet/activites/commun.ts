// Ce que les services d'activités partagent : relecture avec contrôle de visibilité,
// historique, et contrôle des comptes et du jalon visés.
import type { Prisma } from "@/generated/prisma/client";
import { ErreurMetier } from "@/server/inscriptions/executer";

import type { ChampHistorique } from "../constantes";
import {
  CHAMPS_DROITS_ACTIVITE,
  exigerVisible,
  peutEtreAffecte,
  peutRattacherJalon,
  peutVoirActivite,
  peutVoirJalon,
  type ActiviteDroits,
} from "../droits";
import { listerProfils, type Profil } from "../profil";

export const MESSAGES_ACTIVITE = {
  INTROUVABLE: "Activité introuvable.",
  COMPTE_NON_AFFECTABLE:
    "Ce compte ne peut pas être affecté à une activité de cette commission.",
  JALON_INTROUVABLE: "Jalon introuvable.",
  JALON_INCOMPATIBLE: "Ce jalon ne peut pas être rattaché à une activité de cette commission.",
} as const;

export interface Changement {
  champ: ChampHistorique;
  avant: string | null;
  apres: string | null;
}

/** L'activité si elle existe et que le compte la voit ; sinon « introuvable ». */
export async function activiteVisible(tx: Prisma.TransactionClient, profil: Profil, id: string) {
  const trouvee = await tx.activite.findUnique({
    where: { id },
    select: {
      id: true,
      titre: true,
      description: true,
      priorite: true,
      motifBlocage: true,
      avancement: true,
      dateDebut: true,
      echeance: true,
      jalonId: true,
      etiquettes: { select: { cle: true, libelle: true }, orderBy: { cle: "asc" } },
      ...CHAMPS_DROITS_ACTIVITE,
    },
  });
  return exigerVisible(
    trouvee,
    (a) => peutVoirActivite(profil, a),
    MESSAGES_ACTIVITE.INTROUVABLE,
  );
}

export async function historiser(
  tx: Prisma.TransactionClient,
  activiteId: string,
  auteurId: string,
  changements: Changement[],
): Promise<void> {
  if (changements.length === 0) return;
  await tx.historiqueActivite.createMany({
    data: changements.map((changement) => ({ activiteId, auteurId, ...changement })),
  });
}

/** Chaque compte doit être actif et pouvoir être affecté dans la commission. */
export async function verifierAffectations(
  tx: Prisma.TransactionClient,
  commission: string,
  cibles: { champ: "responsableId" | "participantIds"; id: string }[],
): Promise<void> {
  if (cibles.length === 0) return;
  const profils = await listerProfils({ ids: cibles.map(({ id }) => id), client: tx });
  for (const { champ, id } of cibles) {
    const cible = profils.find((p) => p.id === id);
    if (!cible || !peutEtreAffecte(cible, commission)) {
      throw new ErreurMetier(MESSAGES_ACTIVITE.COMPTE_NON_AFFECTABLE, champ);
    }
  }
}

/** Le jalon doit exister et être transversal ou de la commission de l'activité. */
export async function verifierJalon(
  tx: Prisma.TransactionClient,
  profil: Profil,
  activite: ActiviteDroits,
  jalonId: string,
): Promise<void> {
  const jalon = exigerVisible(
    await tx.jalon.findUnique({ where: { id: jalonId }, select: { commission: true } }),
    () => peutVoirJalon(profil),
    MESSAGES_ACTIVITE.JALON_INTROUVABLE,
  );
  if (!peutRattacherJalon(profil, activite, jalon)) {
    throw new ErreurMetier(MESSAGES_ACTIVITE.JALON_INCOMPATIBLE, "jalonId");
  }
}

export const listeIds = (ids: Iterable<string>) => [...ids].sort().join(",") || null;

export const listeLibelles = (etiquettes: { cle: string; libelle: string }[]) =>
  [...etiquettes]
    .sort((a, b) => a.cle.localeCompare(b.cle))
    .map(({ libelle }) => libelle)
    .join(", ") || null;
