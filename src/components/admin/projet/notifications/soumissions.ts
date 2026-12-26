"use server";

// Points d’entrée PUBLICS : le moteur vérifie la session ; chacun n’agit que sur ses
// propres notifications.
import {
  marquerNotificationLue,
  marquerToutesNotificationsLues,
  modifierPreferencesNotifications,
} from "@/server/projet/actions/notifications";

import { conclureProjet, type EtatProjet } from "../socle/conclure";

// Refus (notification disparue) : la page est simplement relue.
export async function soumettreLue(formulaire: FormData): Promise<void> {
  const resultat = await marquerNotificationLue(formulaire.get("id"));
  await conclureProjet(resultat, formulaire, "notification-lue");
}

export async function soumettreToutesLues(formulaire: FormData): Promise<void> {
  const resultat = await marquerToutesNotificationsLues();
  await conclureProjet(resultat, formulaire, "notifications-lues");
}

export async function soumettrePreferences(
  _etat: EtatProjet,
  formulaire: FormData,
): Promise<EtatProjet> {
  const resultat = await modifierPreferencesNotifications({
    rappelsCourriel: formulaire.get("rappelsCourriel") === "oui",
  });
  return conclureProjet(resultat, formulaire, "preferences-enregistrees", ["rappelsCourriel"]);
}
