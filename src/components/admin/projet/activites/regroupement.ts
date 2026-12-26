// Regroupement et découpage de la liste. Module pur ; les activités arrivent par urgence et
// gardent cet ordre dans leur groupe.
import { estClos } from "@/server/projet/constantes";
import type { ResumeActivite } from "@/server/projet/lectures/vues";
import { IDS_COMMISSION, nomCommission } from "@/server/projet/referentiel";

import { LIBELLES_PERIODE, type Periode, periodeDe, PERIODES } from "../socle/formats";

/** Valeurs du paramètre `groupe` ; la première est celle de la page sans paramètre. */
export const GROUPEMENTS = ["echeance", "commission", "personne"] as const;
export type Groupement = (typeof GROUPEMENTS)[number];
export const LIBELLES_GROUPEMENT: Record<Groupement, string> = {
  echeance: "Échéance",
  commission: "Commission",
  personne: "Personne",
};

export interface Groupe {
  cle: string;
  titre: string;
  activites: ResumeActivite[];
}

const CLOSES = "closes";
const SANS_RESPONSABLE = "sans-responsable";
const RANGS_ECHEANCE: readonly string[] = [...PERIODES, CLOSES];

function parCle(
  activites: readonly ResumeActivite[],
  cleDe: (activite: ResumeActivite) => string,
  titreDe: (activite: ResumeActivite, cle: string) => string,
): Groupe[] {
  const groupes = new Map<string, Groupe>();
  for (const activite of activites) {
    const cle = cleDe(activite);
    const groupe = groupes.get(cle) ?? { cle, titre: titreDe(activite, cle), activites: [] };
    groupe.activites.push(activite);
    groupes.set(cle, groupe);
  }
  return [...groupes.values()];
}

/**
 * Groupes non vides, dans l’ordre d’affichage. Par personne : sous le responsable, une seule
 * fois par activité (les participants sont nommés sur la carte), soi d’abord.
 */
export function regrouper(
  activites: readonly ResumeActivite[],
  groupement: Groupement,
  { jour, moi }: { jour: string; moi: string },
): Groupe[] {
  if (groupement === "commission") {
    const rang = (cle: string) => (IDS_COMMISSION as readonly string[]).indexOf(cle);
    return parCle(
      activites,
      ({ commission }) => commission,
      (_, cle) => nomCommission(cle),
    ).sort((a, b) => rang(a.cle) - rang(b.cle));
  }
  if (groupement === "personne") {
    const rang = ({ cle }: Groupe) => (cle === moi ? 0 : cle === SANS_RESPONSABLE ? 2 : 1);
    return parCle(
      activites,
      ({ responsable }) => responsable?.id ?? SANS_RESPONSABLE,
      ({ responsable }, cle) =>
        responsable ? `${responsable.nom}${cle === moi ? " (vous)" : ""}` : "Sans responsable",
    ).sort((a, b) => rang(a) - rang(b) || a.titre.localeCompare(b.titre, "fr"));
  }
  return parCle(
    activites,
    ({ statut, echeance }) => (estClos(statut) ? CLOSES : periodeDe(echeance, jour)),
    (_, cle) => (cle === CLOSES ? "Terminées et annulées" : LIBELLES_PERIODE[cle as Periode]),
  ).sort((a, b) => RANGS_ECHEANCE.indexOf(a.cle) - RANGS_ECHEANCE.indexOf(b.cle));
}

export interface GroupeDePage extends Groupe {
  /** Nombre d’activités du groupe entier, toutes pages comprises. */
  total: number;
  /** Le groupe a commencé sur une page précédente. */
  suite: boolean;
}

/** Une page de la liste groupée ; au-delà de la dernière, rend la dernière. */
export function decouperGroupes(
  groupes: readonly Groupe[],
  page: number,
  parPage: number,
): { page: number; pages: number; groupes: GroupeDePage[] } {
  const total = groupes.reduce((somme, { activites }) => somme + activites.length, 0);
  const pages = Math.max(1, Math.ceil(total / parPage));
  const retenue = Math.min(Math.max(1, page), pages);
  const debut = (retenue - 1) * parPage;
  const fin = debut + parPage;

  const decoupes: GroupeDePage[] = [];
  let rang = 0;
  for (const groupe of groupes) {
    const activites = groupe.activites.slice(Math.max(0, debut - rang), Math.max(0, fin - rang));
    if (activites.length > 0) {
      decoupes.push({
        ...groupe,
        activites,
        total: groupe.activites.length,
        suite: rang < debut,
      });
    }
    rang += groupe.activites.length;
  }
  return { page: retenue, pages, groupes: decoupes };
}
