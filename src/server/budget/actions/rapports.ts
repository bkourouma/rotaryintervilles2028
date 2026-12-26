"use server";

import { avecProfilBudget, lectureBudget, type Resultat } from "../action";
import type { CompteRendu } from "../calcul/compte-rendu";
import type { InfoArrete } from "../rapports/dernier-arrete";
import * as rapports from "../rapports/lectures";
import { periodeTresorerieSchema, situationSchema } from "../validation";

export async function lireTableauDeBordBudget(): Promise<Resultat<rapports.TableauDeBord>> {
  return avecProfilBudget(rapports.tableauDeBord);
}

export async function lireTresorerie(periode?: unknown): Promise<Resultat<rapports.Tresorerie>> {
  return lectureBudget(periodeTresorerieSchema, periode, (donnees, profil) =>
    rapports.tresorerie(profil, donnees),
  );
}

export async function lireSituationCommissions(
  filtres?: unknown,
): Promise<Resultat<rapports.Situation>> {
  return lectureBudget(situationSchema, filtres, (donnees, profil) =>
    rapports.situationParCommission(profil, donnees),
  );
}

export async function lireCompteRenduFinancier(): Promise<
  Resultat<{ compteRendu: CompteRendu } & InfoArrete>
> {
  return avecProfilBudget(rapports.compteRendu);
}
