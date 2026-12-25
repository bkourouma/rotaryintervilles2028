import type { CodeJour } from "@/content/programme";

/** L’aplat de chaque jour, le même que sur l’accueil. */
export const COULEUR_JOUR: Record<CodeJour, string> = {
  mercredi: "var(--jaune)",
  jeudi: "var(--terre)",
  vendredi: "var(--lilas)",
  samedi: "var(--corail)",
  dimanche: "var(--bleu)",
};

/**
 * Le ruban de la semaine, dessiné trois fois. Chaque tracé part du bout du précédent ;
 * les jours sont peints du dernier au premier, le bout rond de l’un couvre le départ du suivant.
 */
export interface DessinRuban {
  cadre: string;
  epaisseur: number;
  traces: Record<CodeJour, string>;
}

export const rubans: Record<"mobile" | "tablette" | "bureau", DessinRuban> = {
  mobile: {
    cadre: "0 0 390 436",
    epaisseur: 60,
    traces: {
      mercredi: "M-60 30H296",
      jeudi: "M296 30A47 47 0 0 1 296 124H94",
      vendredi: "M94 124A47 47 0 0 0 94 218H296",
      samedi: "M296 218A47 47 0 0 1 296 312H94",
      dimanche: "M94 312A47 47 0 0 0 94 406H460",
    },
  },
  tablette: {
    cadre: "0 0 768 658",
    epaisseur: 90,
    traces: {
      mercredi: "M-90 45H617",
      jeudi: "M617 45A71 71 0 0 1 617 187H151",
      vendredi: "M151 187A71 71 0 0 0 151 329H617",
      samedi: "M617 329A71 71 0 0 1 617 471H151",
      dimanche: "M151 471A71 71 0 0 0 151 613H880",
    },
  },
  /* Sur grand écran le ruban monte d’un jour à l’autre, de gauche à droite. */
  bureau: {
    cadre: "0 0 1440 800",
    epaisseur: 100,
    traces: {
      mercredi: "M-100 650H225",
      jeudi: "M225 650C295 650 290 555 360 555H510",
      vendredi: "M510 555C580 555 575 460 645 460H795",
      samedi: "M795 460C865 460 860 365 930 365H1080",
      dimanche: "M1080 365C1150 365 1145 270 1215 270H1560",
    },
  },
};
