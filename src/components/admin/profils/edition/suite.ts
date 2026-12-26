// Fait à annoncer après une écriture, d’après l’état relu en base. Côté serveur.
import { lireMonProfil, lireProfilMembre } from "@/server/profils/actions/profils";

import { etatPublication } from "./affichage";
import { FAITS_EDITION } from "./faits";

export async function lireFicheDe(compteId?: string) {
  const resultat = compteId ? await lireProfilMembre(compteId) : await lireMonProfil();
  return resultat.ok ? resultat.profil : null;
}

export async function faitApresEcriture(objet: "enregistre" | "photo", compteId?: string) {
  const fiche = await lireFicheDe(compteId);
  if (!fiche) return FAITS_EDITION[objet];
  const etat = etatPublication(fiche);
  return etat === "desactive" ? FAITS_EDITION[objet] : FAITS_EDITION[`${objet}-${etat}`];
}
