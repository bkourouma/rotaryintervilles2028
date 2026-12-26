// Textes des réussites de la gestion de projet. Liste fermée, sur le modèle de `../../faits` :
// toute nouvelle écriture d’un écran ajoute son entrée ici. La preuve est dans `temoin.ts`.
import type { Fait } from "../../faits";

export type { Fait };

const succes = (titre: string, detail: string): Fait => ({ type: "succes", titre, detail });
const info = (titre: string, detail: string): Fait => ({ type: "information", titre, detail });

const DEFINITIONS = {
  "activite-creee": succes("Activité créée", "Elle est enregistrée dans sa commission."),
  "activite-modifiee": succes("Activité modifiée", "Les changements sont inscrits à l’historique."),
  "activite-statut-change": succes("Statut changé", "Le changement est inscrit à l’historique."),
  "avancement-enregistre": succes(
    "Avancement enregistré",
    "Le nouveau pourcentage est pris en compte.",
  ),
  "sous-tache-ajoutee": succes("Sous-tâche ajoutée", "Elle est à la fin de la liste."),
  "sous-tache-renommee": succes("Sous-tâche renommée", "Son nouveau libellé est enregistré."),
  "sous-tache-cochee": succes("Sous-tâche faite", "Elle est cochée."),
  "sous-tache-decochee": info("Sous-tâche à refaire", "Elle est décochée."),
  "sous-tache-supprimee": info("Sous-tâche supprimée", "Elle ne figure plus dans la liste."),
  "sous-tache-deplacee": succes("Sous-tâche déplacée", "Le nouvel ordre est enregistré."),
  "commentaire-ajoute": succes(
    "Commentaire ajouté",
    "Il est visible de ceux qui voient l’activité.",
  ),
  "commentaire-modifie": succes("Commentaire modifié", "La nouvelle version est enregistrée."),
  "commentaire-supprime": info("Commentaire supprimé", "Il n’est plus affiché."),
  "piece-retiree": info("Pièce jointe retirée", "Elle ne peut plus être téléchargée."),
  "jalon-cree": succes("Jalon créé", "Il figure dans la liste des jalons."),
  "jalon-modifie": succes("Jalon modifié", "Les changements sont enregistrés."),
  "jalon-statut-change": succes("Statut du jalon changé", "La feuille de route est à jour."),
  "jalon-supprime": info("Jalon supprimé", "Il ne figure plus dans la liste."),
  "feuille-de-route-reprise": succes(
    "Feuille de route reprise",
    "Les jalons qui manquaient ont été ajoutés.",
  ),
  "compte-rendu-cree": succes("Compte rendu créé", "Il est en brouillon."),
  "compte-rendu-enregistre": succes("Compte rendu enregistré", "Il reste en brouillon."),
  "compte-rendu-publie": succes(
    "Compte rendu publié",
    "Les personnes présentes et les membres concernés sont prévenus.",
  ),
  "compte-rendu-brouillon": info(
    "Compte rendu repassé en brouillon",
    "Il peut de nouveau être modifié.",
  ),
  "compte-rendu-supprime": info("Compte rendu supprimé", "Il ne figure plus dans la liste."),
  "action-convertie": succes(
    "Activité créée à partir de l’action",
    "Elle est liée au compte rendu.",
  ),
  "membre-ajoute": succes("Membre ajouté", "Ses droits dans la commission s’appliquent aussitôt."),
  "membre-retire": info("Membre retiré", "Les activités qui lui étaient confiées ne changent pas."),
  "role-change": succes("Rôle changé", "Les nouveaux droits s’appliquent aussitôt."),
  "tresorerie-accordee": succes(
    "Trésorerie accordée",
    "Ce compte peut désormais agir sur le budget.",
  ),
  "tresorerie-retiree": info("Trésorerie retirée", "Ce compte n’a plus cette habilitation."),
  "notification-lue": succes("Notification marquée comme lue", "Elle reste dans la liste."),
  "notifications-lues": succes("Notifications marquées comme lues", "Aucune ne reste à lire."),
  "preferences-enregistrees": succes(
    "Préférences enregistrées",
    "Elles valent pour les prochains rappels.",
  ),
} as const satisfies Record<string, Fait>;

export type CodeFaitProjet = keyof typeof DEFINITIONS;
export const FAITS_PROJET: Readonly<Record<CodeFaitProjet, Fait>> = DEFINITIONS;
