// Lecture commune aux trois vues : mêmes filtres, mêmes activités. Côté serveur seulement ;
// appelée après `exigerCompte`.
import { redirect } from "next/navigation";

import { rechercherActivites } from "@/server/projet/actions/lectures";
import { commissionsVisibles, peutCreerActivite } from "@/server/projet/droits";
import type { Personne, ResumeActivite } from "@/server/projet/lectures/vues";
import type { Profil } from "@/server/projet/profil";
import { type CommissionId, IDS_COMMISSION } from "@/server/projet/referentiel";

import { rassembler } from "../../dossiers/tri";
import { exigerResultat } from "../../garde";
import { CONNEXION_EXPIREE } from "../../url";
import { profilDeLaPage } from "../socle/droits";
import { compterFiltres, estAffecte, type Filtres, filtresMoteur, personnesDe } from "./filtres";
import { filtresMemorises } from "./memoriser";

/** Au-delà, la mémoire du serveur prime ; le comité en est très loin. */
const PLAFOND = 5000;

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

async function lireToutes(filtres: Omit<Filtres, "personne">): Promise<ResumeActivite[]> {
  const { elements } = await rassembler(
    async (page, parPage) =>
      exigerResultat(await rechercherActivites({ ...filtres, page, parPage })),
    PLAFOND,
  );
  return elements;
}

export async function lireEcran(): Promise<EcranActivites> {
  const profil = await profilDeLaPage();
  if (!profil) redirect(CONNEXION_EXPIREE);

  const filtres = await filtresMemorises(profil.id);
  const { personne } = filtres;
  const moteur = filtresMoteur(filtres);
  const toutes = await lireToutes({});
  const retenues = compterFiltres(moteur) > 0 ? await lireToutes(moteur) : toutes;

  return {
    profil,
    filtres,
    activites: personne ? retenues.filter((activite) => estAffecte(activite, personne)) : retenues,
    visibles: toutes.length,
    commissions: commissionsVisibles(profil),
    personnes: personnesDe(toutes, profil.id),
    peutCreer: IDS_COMMISSION.some((commission) => peutCreerActivite(profil, commission)),
  };
}
