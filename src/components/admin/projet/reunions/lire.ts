// Lecture d’un compte rendu côté page : un identifiant mal formé vaut « introuvable ».
import { lireCompteRendu } from "@/server/projet/actions/reunions";

import { lireOuRefuser } from "../socle/lecture";

export async function lireFiche(id: string) {
  const resultat = await lireCompteRendu(id);
  if (!resultat.ok && resultat.erreurs.compteRenduId) return null;
  const lecture = lireOuRefuser(resultat);
  return lecture.acces === "ok" ? lecture.donnees.compteRendu : null;
}
