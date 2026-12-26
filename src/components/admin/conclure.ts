// Suite d’une action de formulaire, côté serveur. Appelé par les fichiers « use server » ;
// n’est pas lui-même un point d’entrée public.
import { redirect, RedirectType } from "next/navigation";

import { compteConnecte } from "@/server/auth/garde";
import type { Resultat } from "@/server/types";

import { CHAMP_RETOUR, type EtatFormulaire } from "./etatFormulaire";
import type { FaitDeclare } from "./faits";
import { sessionRefusee } from "./garde";
import { poserTemoin } from "./temoin";
import { cheminRetour, CONNEXION_EXPIREE } from "./url";

/**
 * Mène à `destination`, avec le témoin qui l’autorise à annoncer `fait` : cette page doit rendre
 * `<BandeauResultat />`. L’adresse est écrite par le serveur ou passe par `cheminRetour`.
 */
export async function annoncer(
  destination: string,
  fait: FaitDeclare,
  reference?: unknown,
): Promise<never> {
  const compte = await compteConnecte();
  if (compte) await poserTemoin(compte.acteur, fait, reference);
  // `replace` : le bouton « Retour » ne ramène pas à un formulaire déjà traité.
  redirect(destination, RedirectType.replace);
}

type Succes<T extends object> = { ok: true } & T;

interface Suite<T extends object> {
  /** Champs dont les saisies reviennent au formulaire après un refus. Jamais un mot de passe. */
  conserver?: readonly string[];
  /** Page d’arrivée en cas de succès, si ce n’est pas celle du formulaire. */
  destination?: string | ((resultat: Succes<T>) => string);
  /** Paramètres d’adresse gardés au retour vers le formulaire : voir `cheminRetour`. */
  parametres?: readonly string[];
}

/**
 * Succès : retour à la page du formulaire (ou `destination`), qui annonce `fait` avec, si le
 * résultat en porte une, la référence de l’inscription. Session coupée : connexion. Refus : état
 * rendu au formulaire, avec les saisies nommées dans `conserver`.
 */
export async function conclure<T extends object>(
  resultat: Resultat<T>,
  formulaire: FormData,
  fait: FaitDeclare | ((resultat: Succes<T>) => FaitDeclare),
  { conserver = [], destination, parametres }: Suite<T> = {},
): Promise<EtatFormulaire> {
  if (resultat.ok) {
    return annoncer(
      typeof destination === "function"
        ? destination(resultat)
        : (destination ?? cheminRetour(formulaire.get(CHAMP_RETOUR), parametres)),
      typeof fait === "function" ? fait(resultat) : fait,
      "reference" in resultat ? resultat.reference : undefined,
    );
  }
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
