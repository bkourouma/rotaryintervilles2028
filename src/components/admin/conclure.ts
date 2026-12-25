// Suite d’une action de formulaire, côté serveur. Appelé par les fichiers « use server » ;
// n’est pas lui-même un point d’entrée public.
import { redirect, RedirectType } from "next/navigation";

import { compteConnecte } from "@/server/auth/garde";
import type { Resultat } from "@/server/types";

import { CHAMP_RETOUR, type EtatFormulaire } from "./etatFormulaire";
import type { CodeFait } from "./faits";
import { sessionRefusee } from "./garde";
import { poserTemoin } from "./temoin";
import { cheminRetour, CONNEXION_EXPIREE, lireReference } from "./url";

/** Retour à la page du formulaire, avec le témoin qui l’autorise à annoncer `code`. */
export async function annoncer(
  formulaire: FormData,
  code: CodeFait,
  reference?: string,
): Promise<never> {
  const compte = await compteConnecte();
  if (compte) await poserTemoin(compte.acteur, { code, reference: lireReference(reference) });
  // `replace` : le bouton « Retour » ne ramène pas à une carte déjà traitée.
  redirect(cheminRetour(formulaire.get(CHAMP_RETOUR)), RedirectType.replace);
}

/**
 * Succès : retour à la page du formulaire, qui annonce `fait`. Session coupée : connexion.
 * Refus : état rendu au formulaire, avec les saisies nommées dans `conserver`.
 */
export async function conclure(
  resultat: Resultat<{ reference?: string }>,
  formulaire: FormData,
  fait: CodeFait,
  conserver: readonly string[] = [],
): Promise<EtatFormulaire> {
  if (resultat.ok) return annoncer(formulaire, fait, resultat.reference);
  if (sessionRefusee(resultat)) redirect(CONNEXION_EXPIREE);

  const valeurs: Record<string, string> = {};
  for (const champ of conserver) {
    const saisie = formulaire.get(champ);
    if (typeof saisie === "string") valeurs[champ] = saisie;
  }
  return { erreurs: resultat.erreurs, valeurs };
}
