"use server";

// Point d’entrée PUBLIC : le moteur vérifie la session et le droit.
import { marquerEnvoye } from "@/server/communication/actions/envois";
import { campagneIdSchema } from "@/server/communication/validation/campagnes";

import { conclure } from "../../conclure";
import type { EtatFormulaire } from "../../etatFormulaire";
import { CHEMINS } from "../commun/chemins";
import { FAITS_WHATSAPP } from "./faits";
import { adresseEcran } from "./file";
import { lireFile } from "./lecture";

/**
 * Marque UNE personne, celle que le formulaire nomme à l’écran : jamais « la première de la
 * file », qui a pu changer. Mène ensuite à la suivante.
 */
export async function soumettreEnvoye(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await marquerEnvoye(formulaire.get("destinataireId"));
  if (!resultat.ok) return conclure(resultat, formulaire, FAITS_WHATSAPP.marque(0));

  const campagne = campagneIdSchema.safeParse(formulaire.get("campagneId"));
  // Le message est marqué : une relecture en échec ne doit pas faire croire le contraire.
  const lue = campagne.success ? await lireFile(campagne.data) : null;
  const file = lue?.ok ? lue.lignes : [];
  const suivante = file.find(({ id }) => id === formulaire.get("suivante")) ?? file.at(0);
  return conclure(resultat, formulaire, FAITS_WHATSAPP.marque(file.length), {
    destination: campagne.success
      ? adresseEcran(campagne.data, {
          personne: suivante?.id,
          marque: String(formulaire.get("destinataireId")),
        })
      : CHEMINS.envois,
  });
}
