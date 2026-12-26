// Lecture commune aux trois vues : mêmes filtres, mêmes activités. Côté serveur seulement ;
// appelée après `exigerCompte`.
import { redirect } from "next/navigation";

import { lireTableauCommission, rechercherActivites } from "@/server/projet/actions/lectures";
import { aujourdhui } from "@/server/projet/dates";
import { commissionsVisibles, peutCreerActivite } from "@/server/projet/droits";
import { comparerUrgence, type Personne, type ResumeActivite } from "@/server/projet/lectures/vues";
import type { Profil } from "@/server/projet/profil";
import { type CommissionId, IDS_COMMISSION } from "@/server/projet/referentiel";

import { rassembler } from "../../dossiers/tri";
import { exigerResultat } from "../../garde";
import { CONNEXION_EXPIREE } from "../../url";
import { profilDeLaPage } from "../socle/droits";
import { type Filtres, filtresMoteur, personnesDe, retenue } from "./filtres";
import { filtresMemorises } from "./memoriser";

/** Au-delà, la mémoire du serveur prime ; le comité en est très loin. */
const PLAFOND = 5000;
/** Plus grande page que le moteur accepte. */
const TAILLE_PAGE = 100;

export interface EcranActivites {
  profil: Profil;
  filtres: Filtres;
  /** Activités retenues par les filtres, par urgence. */
  activites: ResumeActivite[];
  /** Nombre d’activités visibles sans aucun filtre. */
  visibles: number;
  commissions: CommissionId[];
  personnes: Personne[];
  peutCreer: boolean;
}

const chercher = async (filtres: ReturnType<typeof filtresMoteur>, page: number) =>
  exigerResultat(await rechercherActivites({ ...filtres, page, parPage: TAILLE_PAGE }));

/**
 * Toutes les activités visibles. Une page du moteur (100 au plus) suffit d’ordinaire. Au-delà,
 * chaque page rechargerait tout : on lit alors le tableau de chaque commission, d’un seul tenant.
 */
async function lireToutes(commissions: CommissionId[]): Promise<ResumeActivite[]> {
  const premiere = await chercher({}, 1);
  if (premiere.pages <= 1) return premiere.elements;
  const tableaux = await Promise.all(commissions.map((id) => lireTableauCommission(id)));
  return tableaux
    .flatMap((tableau) => exigerResultat(tableau).colonnes)
    .flatMap(({ activites }) => activites)
    .sort(comparerUrgence)
    .slice(0, PLAFOND);
}

/**
 * Activités qui contiennent le texte : seul le moteur lit les descriptions. Au-delà d’une page,
 * une commission à la fois, pour que chaque page suivante ne recharge que celle-là.
 */
async function lireParTexte(
  filtres: ReturnType<typeof filtresMoteur>,
  commissions: CommissionId[],
): Promise<ResumeActivite[]> {
  const premiere = await chercher(filtres, 1);
  if (premiere.pages <= 1) return premiere.elements;
  const cibles = commissions.filter((id) => !filtres.commission || id === filtres.commission);
  const lots = await Promise.all(
    cibles.map((commission) =>
      rassembler((page) => chercher({ ...filtres, commission }, page), PLAFOND),
    ),
  );
  return lots.flatMap(({ elements }) => elements).sort(comparerUrgence).slice(0, PLAFOND);
}

export async function lireEcran(): Promise<EcranActivites> {
  const profil = await profilDeLaPage();
  if (!profil) redirect(CONNEXION_EXPIREE);

  const filtres = await filtresMemorises(profil.id);
  const commissions = commissionsVisibles(profil);
  const toutes = await lireToutes(commissions);
  const retenues = filtres.texte
    ? await lireParTexte(filtresMoteur(filtres), commissions)
    : toutes;
  const jour = aujourdhui();

  return {
    profil,
    filtres,
    activites: retenues.filter((activite) => retenue(activite, filtres, jour)),
    visibles: toutes.length,
    commissions,
    personnes: personnesDe(toutes, profil.id),
    peutCreer: IDS_COMMISSION.some((commission) => peutCreerActivite(profil, commission)),
  };
}
