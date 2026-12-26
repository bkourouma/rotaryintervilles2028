// Filtres communs aux trois vues. Module pur. Ils vivent dans un cookie, jamais dans
// l’adresse : un texte cherché ou une personne n’ont pas à finir dans un historique.
import type { z } from "zod";

import {
  estClos,
  LIBELLES_PRIORITE_ACTIVITE,
  LIBELLES_STATUT_ACTIVITE,
  type PrioriteActivite,
  type StatutActivite,
} from "@/server/projet/constantes";
import type { Personne, ResumeActivite } from "@/server/projet/lectures/vues";
import { type CommissionId, nomCommission } from "@/server/projet/referentiel";
import {
  commissionSchema,
  dateSchema,
  identifiantSchema,
  prioriteSchema,
  rechercheTexteSchema,
  statutActiviteSchema,
} from "@/server/projet/validation/commun";

import { nettoyerTerme } from "../../recherche/memoire";
import {
  jourEnLettres,
  LIBELLES_PERIODE,
  type Periode,
  periodeDe,
  PERIODES,
} from "../socle/formats";

export interface Filtres {
  commission?: CommissionId;
  statut?: StatutActivite;
  priorite?: PrioriteActivite;
  /** Compte affecté : responsable ou participant. */
  personne?: string;
  echeanceDu?: string;
  echeanceAu?: string;
  enRetard?: true;
  texte?: string;
  /** Période du tableau de bord : ouvertes seulement. Posée par « Tout voir ». */
  periode?: Periode;
}

const lire = <T>(schema: z.ZodType<T>, valeur: unknown): T | undefined => {
  const lu = schema.safeParse(valeur);
  return lu.success ? lu.data : undefined;
};

/**
 * Filtres sûrs à partir d’une source quelconque (formulaire, cookie). Une valeur invalide est
 * ignorée ; deux dates inversées sont remises dans l’ordre. Les clés absentes le restent.
 */
export function nettoyerFiltres(source: Record<string, unknown>): Filtres {
  const du = lire(dateSchema, source.echeanceDu);
  const au = lire(dateSchema, source.echeanceAu);
  const inversees = Boolean(du && au && du > au);
  const filtres: Filtres = {
    commission: lire(commissionSchema, source.commission),
    statut: lire(statutActiviteSchema, source.statut),
    priorite: lire(prioriteSchema, source.priorite),
    personne: lire(identifiantSchema, source.personne),
    echeanceDu: inversees ? au : du,
    echeanceAu: inversees ? du : au,
    enRetard: ["on", "true", "1", "oui", true].includes(source.enRetard as string)
      ? true
      : undefined,
    texte: lire(rechercheTexteSchema, nettoyerTerme(source.texte)),
    periode: PERIODES.find((periode) => periode === source.periode),
  };
  return Object.fromEntries(
    Object.entries(filtres).filter(([, valeur]) => valeur !== undefined),
  ) as Filtres;
}

/** Une période (deux dates) compte pour un filtre. */
export function compterFiltres({ echeanceDu, echeanceAu, ...autres }: Filtres): number {
  return Object.keys(autres).length + (echeanceDu || echeanceAu ? 1 : 0);
}

/**
 * Part des filtres que le moteur connaît ; la personne (participants compris) et la période ne
 * s’appliquent qu’ici.
 */
export function filtresMoteur(filtres: Filtres): Omit<Filtres, "personne" | "periode"> {
  const moteur = { ...filtres };
  delete moteur.personne;
  delete moteur.periode;
  return moteur;
}

/**
 * L’activité passe-t-elle les filtres ? Mêmes règles que le moteur, pour ne pas relire la base.
 * Le texte fait exception : il porte sur la description, que seul le moteur lit.
 */
export function retenue(activite: ResumeActivite, filtres: Filtres, jour: string): boolean {
  const { commission, statut, priorite, personne, echeanceDu, echeanceAu, enRetard, periode } =
    filtres;
  const { echeance } = activite;
  return (
    (!commission || activite.commission === commission) &&
    (!statut || activite.statut === statut) &&
    (!priorite || activite.priorite === priorite) &&
    (!echeanceDu || (echeance !== null && echeance >= echeanceDu)) &&
    (!echeanceAu || (echeance !== null && echeance <= echeanceAu)) &&
    (!enRetard || activite.enRetard) &&
    (!periode || (!estClos(activite.statut) && periodeDe(echeance, jour) === periode)) &&
    (!personne || estAffecte(activite, personne))
  );
}

export function estAffecte(
  { responsable, participants }: Pick<ResumeActivite, "responsable" | "participants">,
  personne: string,
): boolean {
  return responsable?.id === personne || participants.some(({ id }) => id === personne);
}

/** Personnes affectées aux activités reçues (celles que le compte voit), par nom, soi d’abord. */
export function personnesDe(
  activites: readonly Pick<ResumeActivite, "responsable" | "participants">[],
  moi: string,
): Personne[] {
  const personnes = new Map<string, Personne>();
  for (const { responsable, participants } of activites) {
    for (const personne of [responsable, ...participants]) {
      if (personne) personnes.set(personne.id, personne);
    }
  }
  return [...personnes.values()].sort(
    (a, b) => Number(b.id === moi) - Number(a.id === moi) || a.nom.localeCompare(b.nom, "fr"),
  );
}

export const PERSONNE_SANS_ACTIVITE = "Personne sans activité visible";

function periodeEnLettres(du?: string, au?: string): string {
  if (du && au) {
    return du === au
      ? `échéance le ${jourEnLettres(du)}`
      : `échéance du ${jourEnLettres(du)} au ${jourEnLettres(au)}`;
  }
  return du
    ? `échéance à partir du ${jourEnLettres(du)}`
    : `échéance jusqu’au ${jourEnLettres(au as string)}`;
}

/** Filtres en toutes lettres, un par entrée, dans l’ordre du formulaire. */
export function decrireFiltres(
  filtres: Filtres,
  personnes: readonly Personne[],
  moi: string,
): string[] {
  const { commission, statut, priorite, personne, echeanceDu, echeanceAu, enRetard, texte } =
    filtres;
  const { periode } = filtres;
  const nom = personnes.find(({ id }) => id === personne)?.nom;
  return [
    texte && `texte «\u00A0${texte}\u00A0»`,
    commission && `commission ${nomCommission(commission)}`,
    personne && (personne === moi ? "mes activités" : (nom ?? PERSONNE_SANS_ACTIVITE.toLowerCase())),
    statut && `statut «\u00A0${LIBELLES_STATUT_ACTIVITE[statut]}\u00A0»`,
    priorite && `priorité ${LIBELLES_PRIORITE_ACTIVITE[priorite].toLowerCase()}`,
    (echeanceDu || echeanceAu) && periodeEnLettres(echeanceDu, echeanceAu),
    enRetard && "en retard",
    periode &&
      `période «\u00A0${LIBELLES_PERIODE[periode]}\u00A0», hors terminées et annulées`,
  ].filter((texteFiltre): texteFiltre is string => Boolean(texteFiltre));
}
