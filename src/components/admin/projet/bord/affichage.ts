// Logique d’affichage du tableau de bord et des commissions. Module pur.
import {
  LIBELLES_CHAMP_HISTORIQUE,
  LIBELLES_STATUT_ACTIVITE,
  type ChampHistorique,
  type RoleCommission,
  type StatutActivite,
} from "@/server/projet/constantes";
import { estJour, formaterJour } from "@/server/projet/dates";
import type { Indicateurs, TableauDeBord } from "@/server/projet/lectures/tableauDeBord";
import type { ResumeActivite } from "@/server/projet/lectures/vues";

import { accorder } from "../../format";
import { LIBELLES_PERIODE, PERIODES, periodeDe, type Periode } from "../socle/formats";

export interface GroupePeriode {
  periode: Periode;
  libelle: string;
  activites: ResumeActivite[];
}

/** Activités ouvertes, rangées par urgence d’échéance ; les périodes vides sont omises. */
export function grouperParPeriode(
  activites: readonly ResumeActivite[],
  jour: string,
): GroupePeriode[] {
  return PERIODES.map((periode) => ({
    periode,
    libelle: LIBELLES_PERIODE[periode],
    activites: activites.filter((a) => periodeDe(a.echeance, jour) === periode),
  })).filter((groupe) => groupe.activites.length > 0);
}

/** « 4 activités, 3 en retard, 1 bloquée » ; le total est toujours dit, les autres zéros tus. */
export function resumeIndicateurs({
  total,
  enRetard,
  bloquees,
}: Pick<Indicateurs, "total" | "enRetard" | "bloquees">): string {
  if (total === 0) return "Aucune activité";
  return [
    accorder(total, "activité"),
    enRetard > 0 ? `${enRetard}\u00A0en retard` : "",
    bloquees > 0 ? accorder(bloquees, "bloquée") : "",
  ]
    .filter(Boolean)
    .join(", ");
}

export function texteCompteARebours({ libelle, moisRestants }: TableauDeBord["compteARebours"]) {
  if (moisRestants === 0) return `La rencontre a lieu en ${libelle}\u00A0: c’est ce mois-ci.`;
  return `Plus que ${moisRestants}\u00A0mois avant la rencontre de ${libelle}.`;
}

export type IndicateursCommission = TableauDeBord["poles"][number]["commissions"][number];

/** Commissions du compte avec leurs nombres, celles qu’il dirige d’abord. */
export function mesCommissions(
  poles: TableauDeBord["poles"],
  appartenances: readonly { commission: string; role: RoleCommission }[],
): (IndicateursCommission & { role: RoleCommission })[] {
  const toutes = poles.flatMap((pole) => pole.commissions);
  return appartenances
    .flatMap(({ commission, role }) => {
      const trouvee = toutes.find((c) => c.commission === commission);
      return trouvee ? [{ ...trouvee, role }] : [];
    })
    .sort((a, b) => Number(b.role === "RESPONSABLE") - Number(a.role === "RESPONSABLE"));
}

/** Retards puis blocages, sans doublon. */
export function retardsEtBlocages(
  enRetard: readonly ResumeActivite[],
  bloquees: readonly ResumeActivite[],
): ResumeActivite[] {
  const deja = new Set(enRetard.map((a) => a.id));
  return [...enRetard, ...bloquees.filter((a) => !deja.has(a.id))];
}

const VERBES: Record<ChampHistorique, string> = {
  creation: "a créé",
  titre: "a renommé",
  description: "a modifié la description de",
  commission: "a changé la commission de",
  responsable: "a changé le responsable de",
  participants: "a changé les participants de",
  priorite: "a changé la priorité de",
  statut: "a changé le statut de",
  motifBlocage: "a mis à jour le motif de blocage de",
  avancement: "a mis à jour l’avancement de",
  dateDebut: "a changé la date de début de",
  echeance: "a changé l’échéance de",
  jalon: "a changé le jalon de",
  sousTaches: "a modifié les sous-tâches de",
  etiquettes: "a modifié les étiquettes de",
  piecesJointes: "a modifié les pièces jointes de",
};

/** Nouvelle valeur dite en clair ; jamais d’identifiant ni de texte libre. */
function valeurLisible(champ: string, apres: string | null): string | null {
  if (champ === "statut") return LIBELLES_STATUT_ACTIVITE[apres as StatutActivite] ?? null;
  if (champ === "avancement") return apres === null ? null : `${apres}\u00A0%`;
  if (champ === "echeance" || champ === "dateDebut") {
    if (apres === null) return "aucune";
    return estJour(apres) ? formaterJour(apres) : null;
  }
  return null;
}

/** « Nom a changé le statut de « Titre » : En cours. » */
export function phraseHistorique(
  auteur: string,
  champ: string,
  apres: string | null,
  titre: string,
): string {
  const verbe =
    VERBES[champ as ChampHistorique] ??
    `a modifié « ${LIBELLES_CHAMP_HISTORIQUE[champ as ChampHistorique] ?? champ} » de`;
  const valeur = valeurLisible(champ, apres);
  return `${auteur} ${verbe} « ${titre} »${valeur ? `\u00A0: ${valeur}` : ""}.`;
}
