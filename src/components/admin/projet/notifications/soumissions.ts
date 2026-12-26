"use server";

// Points d’entrée PUBLICS : le moteur vérifie la session ; chacun n’agit que sur ses
// propres notifications.
import {
  marquerNotificationLue,
  marquerToutesNotificationsLues,
  modifierPreferencesNotifications,
} from "@/server/projet/actions/notifications";

import { conclure } from "../../conclure";
import type { EtatFormulaire } from "../../etatFormulaire";
import { FAITS_PROJET } from "../socle/faits";
import { PARAMETRES_PROJET } from "../socle/retour";

// Refus (notification disparue) : la page est simplement relue.
export async function soumettreLue(formulaire: FormData): Promise<void> {
  const resultat = await marquerNotificationLue(formulaire.get("id"));
  await conclure(resultat, formulaire, FAITS_PROJET["notification-lue"], {
    parametres: PARAMETRES_PROJET,
  });
}

export async function soumettreToutesLues(formulaire: FormData): Promise<void> {
  const resultat = await marquerToutesNotificationsLues();
  await conclure(resultat, formulaire, FAITS_PROJET["notifications-lues"], {
    parametres: PARAMETRES_PROJET,
  });
}

export async function soumettrePreferences(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await modifierPreferencesNotifications({
    rappelsCourriel: formulaire.get("rappelsCourriel") === "oui",
  });
  return conclure(resultat, formulaire, FAITS_PROJET["preferences-enregistrees"], {
    conserver: ["rappelsCourriel"],
    parametres: PARAMETRES_PROJET,
  });
}
