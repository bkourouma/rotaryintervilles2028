"use server";

// Point d’entrée PUBLIC : le moteur vérifie la session et le droit.
import {
  marquerEnvoye,
  signalerNumeroInjoignable,
} from "@/server/communication/actions/envois";
import { MESSAGES_CAMPAGNE } from "@/server/communication/campagnes/messages";
import { campagneIdSchema } from "@/server/communication/validation/campagnes";

import { annoncer, conclure } from "../../conclure";
import type { EtatFormulaire } from "../../etatFormulaire";
import { CHEMINS } from "../commun/chemins";
import { FAITS_WHATSAPP } from "./faits";
import { adresseEcran } from "./file";
import { lireFile } from "./lecture";

/** La ligne a déjà été close autrement : la page est relue, et le dit. */
const DEJA_TRAITE: readonly string[] = [
  MESSAGES_CAMPAGNE.DEJA_MARQUE_ENVOYE,
  MESSAGES_CAMPAGNE.DEJA_INJOIGNABLE,
];

/**
 * Clôt UNE personne, celle que le formulaire nomme à l’écran : jamais « la première de la
 * file », qui a pu changer. Mène ensuite à la suivante.
 */
async function clore(
  formulaire: FormData,
  action: typeof marquerEnvoye,
  fait: (restants: number) => Parameters<typeof annoncer>[1],
  envoye: boolean,
): Promise<EtatFormulaire> {
  const destinataireId = String(formulaire.get("destinataireId"));
  const campagne = campagneIdSchema.safeParse(formulaire.get("campagneId"));
  const resultat = await action(formulaire.get("destinataireId"));
  if (!resultat.ok) {
    const deja = resultat.erreurs._global?.find((message) => DEJA_TRAITE.includes(message));
    // Sans relecture, le refus se perdrait avec le formulaire, qui disparaît de la page.
    if (deja && campagne.success) {
      return annoncer(
        adresseEcran(campagne.data, { personne: destinataireId }),
        FAITS_WHATSAPP.dejaTraite(deja),
      );
    }
    return conclure(resultat, formulaire, fait(0));
  }

  // La ligne est close : une relecture en échec ne doit pas faire croire le contraire.
  const lue = campagne.success ? await lireFile(campagne.data) : null;
  const file = lue?.ok ? lue.lignes : [];
  const suivante = file.find(({ id }) => id === formulaire.get("suivante")) ?? file.at(0);
  return conclure(resultat, formulaire, fait(file.length), {
    destination: campagne.success
      ? adresseEcran(campagne.data, {
          personne: suivante?.id,
          marque: envoye ? destinataireId : undefined,
        })
      : CHEMINS.envois,
  });
}

export async function soumettreEnvoye(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  return clore(formulaire, marquerEnvoye, FAITS_WHATSAPP.marque, true);
}

export async function soumettreInjoignable(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  return clore(formulaire, signalerNumeroInjoignable, FAITS_WHATSAPP.injoignable, false);
}
