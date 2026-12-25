// Tableau de bord : des nombres pour toutes les commissions, des titres seulement pour
// celles que le compte voit. Aucun montant.
import { db } from "@/server/db";

import { STATUTS_ACTIVITE, STATUTS_OUVERTS, type StatutActivite } from "../constantes";
import { aujourdhui, comparerEcheances, echeancePassee, formaterMois } from "../dates";
import { commissionsVisibles, exiger, peutVoirTableauDeBord, type Profil } from "../droits";
import { assurerJalonsFeuilleDeRoute } from "../jalons/feuilleDeRoute";
import { COMMISSIONS, POLES, type CommissionId, type PoleId } from "../referentiel";
import {
  CHAMPS_JALON,
  estEnRetard,
  lireActivites,
  vueJalon,
  type ResumeActivite,
  type VueJalon,
} from "./vues";

/** Mois de la rencontre : aucun quantième n'est arrêté. */
export const MOIS_RENCONTRE = "2028-02";
export const NOMBRE_PROCHAINS_JALONS = 5;

export interface Indicateurs {
  total: number;
  parStatut: Record<StatutActivite, number>;
  enRetard: number;
  bloquees: number;
  /**
   * Moyenne en pourcentage des activités non annulées, une activité terminée comptant
   * pour 100. `null` s'il n'y en a aucune.
   */
  avancement: number | null;
}

export interface TableauDeBord {
  compteARebours: { mois: string; libelle: string; moisRestants: number };
  global: Indicateurs;
  poles: (Indicateurs & {
    pole: PoleId;
    nom: string;
    commissions: (Indicateurs & { commission: CommissionId; nom: string })[];
  })[];
  /** Des commissions visibles seulement : les nombres ci-dessus les couvrent toutes. */
  activitesEnRetard: ResumeActivite[];
  activitesBloquees: ResumeActivite[];
  prochainsJalons: VueJalon[];
}

/** Mois calendaires jusqu'au mois de la rencontre ; 0 à partir de celui-ci. */
export function moisRestants(jour: string): number {
  const rang = (mois: string) => Number(mois.slice(0, 4)) * 12 + Number(mois.slice(5, 7));
  return Math.max(0, rang(MOIS_RENCONTRE) - rang(jour));
}

interface Mesure {
  commission: string;
  statut: StatutActivite;
  avancement: number;
  echeance: string | null;
}

function mesurer(activites: Mesure[], jour: string): Indicateurs {
  const parStatut = Object.fromEntries(
    STATUTS_ACTIVITE.map((statut) => [
      statut,
      activites.filter((a) => a.statut === statut).length,
    ]),
  ) as Record<StatutActivite, number>;
  const comptees = activites.filter((a) => a.statut !== "ANNULEE");
  const somme = comptees.reduce(
    (total, a) => total + (a.statut === "TERMINEE" ? 100 : a.avancement),
    0,
  );
  return {
    total: activites.length,
    parStatut,
    enRetard: activites.filter((a) => estEnRetard(a, jour)).length,
    bloquees: parStatut.BLOQUEE,
    avancement: comptees.length === 0 ? null : Math.round(somme / comptees.length),
  };
}

export async function tableauDeBord(profil: Profil): Promise<TableauDeBord> {
  exiger(peutVoirTableauDeBord(profil));
  await assurerJalonsFeuilleDeRoute(profil.id);
  const jour = aujourdhui();

  const [mesures, signalees, jalons] = await Promise.all([
    // Ni titre ni identifiant : cette requête couvre aussi les commissions invisibles.
    db.activite.findMany({
      select: { commission: true, statut: true, avancement: true, echeance: true },
    }),
    lireActivites(
      {
        commission: { in: commissionsVisibles(profil) },
        statut: { in: [...STATUTS_OUVERTS] },
        OR: [{ statut: "BLOQUEE" }, { echeance: { lt: jour } }],
      },
      jour,
    ),
    db.jalon.findMany({
      where: { statut: "A_VENIR", precision: { not: "SANS_DATE" } },
      select: CHAMPS_JALON,
      orderBy: [{ titre: "asc" }, { id: "asc" }],
    }),
  ]);

  const des = (commissions: string[]) =>
    mesurer(
      mesures.filter((mesure) => commissions.includes(mesure.commission)),
      jour,
    );

  return {
    compteARebours: {
      mois: MOIS_RENCONTRE,
      libelle: formaterMois(MOIS_RENCONTRE),
      moisRestants: moisRestants(jour),
    },
    global: mesurer(mesures, jour),
    poles: POLES.map(({ id: pole, nom }) => {
      const siennes = COMMISSIONS.filter((c) => c.pole === pole);
      return {
        pole,
        nom,
        ...des(siennes.map((c) => c.id)),
        commissions: siennes.map((c) => ({ commission: c.id, nom: c.nom, ...des([c.id]) })),
      };
    }),
    activitesEnRetard: signalees.filter((a) => a.enRetard),
    activitesBloquees: signalees.filter((a) => a.statut === "BLOQUEE"),
    prochainsJalons: jalons
      .filter((jalon) => !echeancePassee(jalon, jour))
      .sort(comparerEcheances)
      .slice(0, NOMBRE_PROCHAINS_JALONS)
      .map((jalon) => vueJalon(jalon, jour)),
  };
}
