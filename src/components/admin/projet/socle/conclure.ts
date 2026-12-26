// Suite d’une action de formulaire de la gestion de projet. Appelé par les fichiers
// « use server » ; n’est pas lui-même un point d’entrée public.
import { redirect, RedirectType } from "next/navigation";

import { compteConnecte } from "@/server/auth/garde";
import type { Resultat } from "@/server/types";

import { CHAMP_RETOUR, type EtatFormulaire } from "../../etatFormulaire";
import { sessionRefusee } from "../../garde";
import { CONNEXION_EXPIREE } from "../../url";
import type { CodeFaitProjet } from "./faits";
import { cheminRetourProjet } from "./retour";
import { poserTemoinProjet } from "./temoin";

export { cheminRetourProjet };

export interface EtatProjet extends EtatFormulaire {
  /** Toutes les valeurs de chaque champ conservé (cases à cocher, listes multiples). */
  listes?: Record<string, string[]>;
}

/**
 * Retour à la page du formulaire (champ caché `retour`), ou à `destination` (fiche qui vient
 * d’être créée, liste après une suppression), avec le témoin qui l’autorise à annoncer `fait`.
 */
export async function annoncerProjet(
  formulaire: FormData,
  fait: CodeFaitProjet,
  destination?: string,
): Promise<never> {
  const compte = await compteConnecte();
  if (compte) await poserTemoinProjet(compte.acteur, fait);
  // `replace` : le bouton « Retour » ne ramène pas à un formulaire déjà traité.
  redirect(cheminRetourProjet(destination ?? formulaire.get(CHAMP_RETOUR)), RedirectType.replace);
}

/**
 * Succès : redirection et annonce de `fait`. Session coupée : connexion. Refus : erreurs
 * rendues au formulaire, avec les saisies nommées dans `conserver` (`valeurs` : la première ;
 * `listes` : toutes).
 */
export async function conclureProjet(
  resultat: Resultat<object>,
  formulaire: FormData,
  fait: CodeFaitProjet,
  conserver: readonly string[] = [],
  destination?: string,
): Promise<EtatProjet> {
  if (resultat.ok) return annoncerProjet(formulaire, fait, destination);
  if (sessionRefusee(resultat)) redirect(CONNEXION_EXPIREE);

  const valeurs: Record<string, string> = {};
  const listes: Record<string, string[]> = {};
  for (const champ of conserver) {
    const saisies = formulaire.getAll(champ).filter((v): v is string => typeof v === "string");
    listes[champ] = saisies;
    if (saisies.length > 0) valeurs[champ] = saisies[0];
  }
  return { erreurs: resultat.erreurs, valeurs, listes };
}
