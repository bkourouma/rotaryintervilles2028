// Lecture commune aux trois vues : mêmes filtres, mêmes activités. Côté serveur seulement ;
// appelée après `exigerCompte`.
import { redirect } from "next/navigation";

import { listerActivitesVisibles } from "@/server/projet/actions/lectures";
import { aujourdhui } from "@/server/projet/dates";
import { commissionsVisibles, peutCreerActivite } from "@/server/projet/droits";
import type { Personne, ResumeActivite } from "@/server/projet/lectures/vues";
import type { Profil } from "@/server/projet/profil";
import { type CommissionId, IDS_COMMISSION } from "@/server/projet/referentiel";

import { exigerResultat } from "../../garde";
import { CONNEXION_EXPIREE } from "../../url";
import { profilDeLaPage } from "../socle/droits";
import { type Filtres, filtresMoteur, personnesDe, retenue } from "./filtres";
import { filtresMemorises } from "./memoriser";

export interface EcranActivites {
  profil: Profil;
  filtres: Filtres;
  /** Activités retenues par les filtres, par urgence. */
  activites: ResumeActivite[];
  /** Nombre d’activités visibles sans aucun filtre. */
  visibles: number;
  /** Le serveur a tronqué la liste (5000 activités au plus). */
  plafondAtteint: boolean;
  commissions: CommissionId[];
  personnes: Personne[];
  peutCreer: boolean;
}

const lire = async (filtres: ReturnType<typeof filtresMoteur>) =>
  exigerResultat(await listerActivitesVisibles(filtres));

export async function lireEcran(): Promise<EcranActivites> {
  const profil = await profilDeLaPage();
  if (!profil) redirect(CONNEXION_EXPIREE);

  const filtres = await filtresMemorises(profil.id);
  const commissions = commissionsVisibles(profil);
  const tout = await lire({});
  const toutes = tout.activites;
  // Seul le moteur lit les descriptions ; liste tronquée, il filtre aussi avant le plafond.
  const moteur = filtresMoteur(filtres);
  const relire = filtres.texte || (tout.plafondAtteint && Object.keys(moteur).length > 0);
  const lues = relire ? await lire(moteur) : tout;
  const jour = aujourdhui();

  return {
    profil,
    filtres,
    activites: lues.activites.filter((activite) => retenue(activite, filtres, jour)),
    visibles: tout.total,
    plafondAtteint: lues.plafondAtteint,
    commissions,
    personnes: personnesDe(toutes, profil.id),
    peutCreer: IDS_COMMISSION.some((commission) => peutCreerActivite(profil, commission)),
  };
}
