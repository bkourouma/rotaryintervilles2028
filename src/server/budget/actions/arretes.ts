"use server";

import { avecProfilBudget, ecritureBudget, lectureBudget, type Resultat } from "../action";
import * as arretes from "../arretes";
import { arreteIdSchema, arretSchema } from "../validation";

export async function arreterComptes(entree: unknown): Promise<Resultat<{ id: string }>> {
  return ecritureBudget(arretSchema, entree, (donnees, profil) =>
    arretes.arreter(profil, donnees),
  );
}

export async function listerArretes(): Promise<Resultat<{ arretes: arretes.ResumeArrete[] }>> {
  return avecProfilBudget(arretes.lister);
}

export async function lireArrete(entree: unknown): Promise<Resultat<arretes.Arrete>> {
  return lectureBudget(arreteIdSchema, entree, ({ arreteId }, profil) =>
    arretes.lire(profil, arreteId),
  );
}
