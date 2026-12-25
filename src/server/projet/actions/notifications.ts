"use server";

// Notifications du compte connecté : aucune action ne prend d'identifiant de compte.
import { avecProfil, ecritureProjet, lectureProjet } from "../action";
import * as notifications from "../notifications";
import {
  identifiantNotificationSchema,
  listeNotificationsSchema,
  preferencesNotificationsSchema,
  sansEntreeSchema,
} from "../validation/notifications";

export async function listerNotifications(entree: unknown = {}) {
  return lectureProjet(listeNotificationsSchema, entree, (filtres, profil) =>
    notifications.lister(profil.id, filtres),
  );
}

export async function compterNotificationsNonLues() {
  return avecProfil(async (profil) => ({
    nonLues: await notifications.compterNonLues(profil.id),
  }));
}

export async function marquerNotificationLue(id: unknown) {
  return ecritureProjet(
    identifiantNotificationSchema,
    id,
    async (notificationId, profil) => {
      await notifications.marquerLue(profil.id, notificationId);
      return { id: notificationId };
    },
    "id",
  );
}

export async function marquerToutesNotificationsLues() {
  return ecritureProjet(sansEntreeSchema, {}, async (_, profil) => ({
    marquees: await notifications.marquerToutesLues(profil.id),
  }));
}

export async function lirePreferencesNotifications() {
  return avecProfil((profil) => notifications.lirePreferences(profil.id));
}

export async function modifierPreferencesNotifications(entree: unknown) {
  return ecritureProjet(preferencesNotificationsSchema, entree, ({ rappelsCourriel }, profil) =>
    notifications.enregistrerPreferences(profil.id, rappelsCourriel),
  );
}
