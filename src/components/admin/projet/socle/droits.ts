// Droits d’affichage sur les listes, qui ne renvoient pas les droits. Côté serveur seulement ;
// les actions revérifient toujours.
import { cache } from "react";

import { STATUTS_ACTIVITE, type StatutActivite } from "@/server/projet/constantes";
import { type ActiviteDroits, peutChangerStatutActivite } from "@/server/projet/droits";
import type { ResumeActivite } from "@/server/projet/lectures/vues";
import { type Profil, profilConnecte } from "@/server/projet/profil";

/** Profil du compte connecté, relu une fois par requête. */
export const profilDeLaPage = cache(profilConnecte);

type ActiviteLue = Pick<ResumeActivite, "commission" | "statut" | "responsable" | "participants">;

/** Forme attendue par les fonctions `peut…` d’une activité. */
export function versActiviteDroits({
  commission,
  statut,
  responsable,
  participants,
}: ActiviteLue): ActiviteDroits {
  return {
    commission,
    statut,
    responsableId: responsable?.id ?? null,
    participants: participants.map(({ id }) => ({ compteId: id })),
  };
}

/** Statuts, autres que l’actuel, que ce compte peut donner à l’activité. */
export function statutsPermis(profil: Profil | null, activite: ActiviteLue): StatutActivite[] {
  if (!profil) return [];
  const droits = versActiviteDroits(activite);
  return STATUTS_ACTIVITE.filter(
    (statut) => statut !== activite.statut && peutChangerStatutActivite(profil, droits, statut),
  );
}
