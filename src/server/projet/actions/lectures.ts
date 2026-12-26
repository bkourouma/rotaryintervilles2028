"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC : elle doit passer par
// `lectureProjet`, qui vérifie la session avant toute lecture. Les droits sont vérifiés
// dans les services de `../lectures`. Aucune ne rafraîchit de page.
import type { Page } from "@/server/admin/pagination";

import { lectureProjet, type Resultat } from "../action";
import * as activites from "../lectures/activites";
import { calendrier, type Calendrier } from "../lectures/calendrier";
import { comptesAffectables } from "../lectures/comptes";
import { detailActivite, type DetailActivite } from "../lectures/detail";
import { listerJalons, type JalonListe } from "../lectures/jalons";
import { tableauDeBord, type TableauDeBord } from "../lectures/tableauDeBord";
import type { Personne, ResumeActivite } from "../lectures/vues";
import { commissionSchema, identifiantSchema } from "../validation/commun";
import * as schemas from "../validation/lectures";

export async function lireMesActivites(
  entree?: unknown,
): Promise<Resultat<{ activites: ResumeActivite[] }>> {
  return lectureProjet(schemas.mesActivitesSchema, entree ?? {}, (options, profil) =>
    activites.mesActivites(profil, options),
  );
}

export async function lireTableauCommission(
  commission: unknown,
): Promise<Resultat<activites.TableauCommission>> {
  return lectureProjet(
    commissionSchema,
    commission,
    (id, profil) => activites.tableauCommission(profil, id),
    "commission",
  );
}

export async function lireCalendrier(entree: unknown): Promise<Resultat<Calendrier>> {
  return lectureProjet(schemas.calendrierSchema, entree, (intervalle, profil) =>
    calendrier(profil, intervalle),
  );
}

export async function lireTableauDeBord(): Promise<Resultat<TableauDeBord>> {
  return lectureProjet(schemas.sansEntreeSchema, undefined, (_, profil) =>
    tableauDeBord(profil),
  );
}

export async function rechercherActivites(
  filtres?: unknown,
): Promise<Resultat<Page<ResumeActivite>>> {
  return lectureProjet(schemas.filtresActivitesSchema, filtres ?? {}, (lus, profil) =>
    activites.rechercherActivites(profil, lus),
  );
}

/**
 * Mêmes droits et filtres que `rechercherActivites`, sans pagination (`page` et `parPage`
 * sont ignorés). `plafondAtteint` : plus de 5000 activités, la liste est tronquée.
 */
export async function listerActivitesVisibles(
  filtres?: unknown,
): Promise<Resultat<activites.ActivitesVisibles>> {
  return lectureProjet(schemas.filtresActivitesSchema, filtres ?? {}, (lus, profil) =>
    activites.activitesVisibles(profil, lus),
  );
}

export async function lireActivite(activiteId: unknown): Promise<Resultat<DetailActivite>> {
  return lectureProjet(
    identifiantSchema,
    activiteId,
    (id, profil) => detailActivite(profil, id),
    "activiteId",
  );
}

export async function lireJalons(): Promise<Resultat<{ jalons: JalonListe[] }>> {
  return lectureProjet(schemas.sansEntreeSchema, undefined, (_, profil) => listerJalons(profil));
}

/** Pour les formulaires : réservée à qui peut créer une activité dans la commission. */
export async function listerComptesAffectables(
  commission: unknown,
): Promise<Resultat<{ comptes: Personne[] }>> {
  return lectureProjet(
    commissionSchema,
    commission,
    (id, profil) => comptesAffectables(profil, id),
    "commission",
  );
}
