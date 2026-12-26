// Faits annoncés après une action des écrans de documents. Le refus d’un envoi sert aussi au
// justificatif d’une dépense : les deux passent par `partage/relais.ts`.
import { declarerFaits } from "@/components/admin/faits";

export const FAITS_DOCUMENTS = declarerFaits("documents", {
  "dossier-cree": {
    type: "succes",
    titre: "Dossier créé",
    detail: "Il apparaît dans la liste des dossiers.",
  },
  "dossier-renomme": {
    type: "succes",
    titre: "Dossier renommé",
    detail: "Le nouveau nom est enregistré.",
  },
  "dossier-deplace": {
    type: "succes",
    titre: "Dossier déplacé",
    detail: "Ses sous-dossiers et ses documents l’ont suivi.",
  },
  "dossier-supprime": {
    type: "succes",
    titre: "Dossier supprimé",
    detail: "Le dossier vide a été retiré.",
  },
  "document-introuvable": {
    type: "erreur",
    titre: "Document introuvable",
    detail: "Ce document n’existe pas, ou votre compte ne permet pas de le consulter.",
  },
  "document-depose": {
    type: "succes",
    titre: "Document déposé",
    detail: "Il est enregistré comme brouillon.",
  },
  /** Après un envoi confirmé : la version est relue, son numéro est connu. */
  "version-ajoutee": (numero: number) => ({
    type: "succes",
    titre: "Nouvelle version ajoutée",
    detail: `La version ${numero} est la version courante.`,
  }),
  /** Envoi sans JavaScript : la route ne connaît pas le numéro. */
  "version-envoyee": {
    type: "succes",
    titre: "Nouvelle version ajoutée",
    detail: "Elle est devenue la version courante.",
  },
  "document-modifie": {
    type: "succes",
    titre: "Document modifié",
    detail: "Le titre et la description sont à jour.",
  },
  "document-deplace": {
    type: "succes",
    titre: "Document déplacé",
    detail: "Il est rangé à son nouvel emplacement.",
  },
  "statut-change": {
    type: "succes",
    titre: "Statut changé",
    detail: "Le nouveau statut est enregistré.",
  },
  "visibilite-enregistree": {
    type: "succes",
    titre: "Visibilité enregistrée",
    detail: "Les accès au document sont à jour.",
  },
  "version-reprise": (reprise: string, nouvelle: number) => ({
    type: "succes",
    titre: "Version reprise",
    detail: `La version ${reprise} est reprise en version ${nouvelle}.`,
  }),
  "lien-ajoute": {
    type: "succes",
    titre: "Lien ajouté",
    detail: "Le document est une référence de la dépense\u00A0: il ne vaut pas justificatif.",
  },
  "lien-retire": {
    type: "succes",
    titre: "Lien retiré",
    detail: "Le document reste en place.",
  },
  "document-a-la-corbeille": {
    type: "succes",
    titre: "Document mis à la corbeille",
    detail: "Il peut être restauré pendant le délai affiché.",
  },
  "document-restaure": {
    type: "succes",
    titre: "Document restauré",
    detail: "Il est de nouveau dans la bibliothèque.",
  },
  "document-purge": (fichiersNonEffaces: number) => ({
    type: "succes",
    titre: "Document supprimé définitivement",
    detail:
      fichiersNonEffaces > 0
        ? "Un fichier n’a pas pu être effacé du disque\u00A0: prévenez l’administrateur technique."
        : "Ses fichiers ont été effacés.",
  }),
  "envoi-refuse": (messages: string) => ({
    type: "erreur",
    titre: "L’envoi n’a pas été fait",
    detail: messages,
  }),
});
