// Calendrier entre deux jours inclus : activités, jalons datés et réunions visibles.
import { db } from "@/server/db";

import type { StatutCompteRendu } from "../constantes";
import { aujourdhui, comparerEcheances, echeanceEntre } from "../dates";
import {
  commissionsVisibles,
  filtreComptesRendusVisibles,
  peutVoirJalon,
  type Profil,
} from "../droits";
import { assurerJalonsFeuilleDeRoute } from "../jalons/feuilleDeRoute";
import { LIBELLE_PLENIERE, nomCommission } from "../referentiel";
import { CHAMPS_JALON, lireActivites, vueJalon, type ResumeActivite, type VueJalon } from "./vues";

export interface VueReunion {
  id: string;
  titre: string;
  date: string;
  commission: string | null;
  nomCommission: string;
  lieu: string | null;
  statut: StatutCompteRendu;
}

export interface Calendrier {
  du: string;
  au: string;
  activites: ResumeActivite[];
  jalons: VueJalon[];
  reunions: VueReunion[];
}

/**
 * Une activité figure si sa période (début à échéance, ou le seul jour connu) touche
 * l'intervalle. Les activités et les jalons annulés n'y figurent pas.
 */
export async function calendrier(
  profil: Profil,
  { du, au }: { du: string; au: string },
): Promise<Calendrier> {
  await assurerJalonsFeuilleDeRoute(profil.id);
  const jour = aujourdhui();

  const [activites, jalons, reunions] = await Promise.all([
    lireActivites(
      {
        commission: { in: commissionsVisibles(profil) },
        statut: { not: "ANNULEE" },
        OR: [
          { dateDebut: { lte: au }, echeance: { gte: du } },
          { dateDebut: null, echeance: { gte: du, lte: au } },
          { echeance: null, dateDebut: { gte: du, lte: au } },
        ],
      },
      jour,
    ),
    peutVoirJalon(profil)
      ? db.jalon.findMany({
          where: { statut: { not: "ANNULE" }, precision: { not: "SANS_DATE" } },
          select: CHAMPS_JALON,
          orderBy: [{ titre: "asc" }, { id: "asc" }],
        })
      : [],
    db.compteRendu.findMany({
      where: { date: { gte: du, lte: au }, ...filtreComptesRendusVisibles(profil) },
      select: {
        id: true,
        titre: true,
        date: true,
        commission: true,
        lieu: true,
        statut: true,
      },
      orderBy: [{ date: "asc" }, { titre: "asc" }, { id: "asc" }],
    }),
  ]);

  return {
    du,
    au,
    activites,
    jalons: jalons
      .filter((jalon) => echeanceEntre(jalon, du, au))
      .sort(comparerEcheances)
      .map((jalon) => vueJalon(jalon, jour)),
    reunions: reunions.map((reunion) => ({
      ...reunion,
      nomCommission: reunion.commission ? nomCommission(reunion.commission) : LIBELLE_PLENIERE,
    })),
  };
}
