// Suite d’une action de formulaire des écrans Documents et Finances, côté serveur. Appelé par
// les fichiers « use server » ; n’est pas lui-même un point d’entrée public.
import { redirect, RedirectType } from "next/navigation";

import { CHAMP_RETOUR, type EtatFormulaire } from "@/components/admin/etatFormulaire";
import { sessionRefusee } from "@/components/admin/garde";
import { cheminRetour, CONNEXION_EXPIREE } from "@/components/admin/url";
import { compteConnecte } from "@/server/auth/garde";
import type { Resultat } from "@/server/types";

import { type Annonce, poserAnnonce } from "./annonce";

/** Pose l’annonce puis mène à `destination`, dont la page doit rendre `<BandeauLot />`. */
export async function annoncerEt(destination: string, annonce: Annonce): Promise<never> {
  const compte = await compteConnecte();
  if (compte) await poserAnnonce(compte.acteur, annonce);
  redirect(destination, RedirectType.replace);
}

interface Suite<T extends object> {
  /** Saisies (champs texte) à rendre au formulaire après un refus. */
  conserver?: readonly string[];
  /** Page d’arrivée en cas de succès, si ce n’est pas la page du formulaire. */
  destination?: string | ((resultat: { ok: true } & T) => string);
}

/** Comme `conclure` de l’espace, avec un texte d’annonce propre à l’écran. */
export async function conclureLot<T extends object>(
  resultat: Resultat<T>,
  formulaire: FormData,
  annonce: Annonce | ((resultat: { ok: true } & T) => Annonce),
  { conserver = [], destination }: Suite<T> = {},
): Promise<EtatFormulaire> {
  if (resultat.ok) {
    const vers =
      typeof destination === "function"
        ? destination(resultat)
        : (destination ?? cheminRetour(formulaire.get(CHAMP_RETOUR)));
    return annoncerEt(vers, typeof annonce === "function" ? annonce(resultat) : annonce);
  }
  if (sessionRefusee(resultat)) redirect(CONNEXION_EXPIREE);

  const valeurs: Record<string, string> = {};
  for (const champ of conserver) {
    const saisie = formulaire.get(champ);
    if (typeof saisie === "string") valeurs[champ] = saisie;
  }
  return { erreurs: resultat.erreurs, valeurs };
}
