// Faits annoncés sur la fiche d’une entreprise. Ni nom d’entreprise ni montant.
import { declarerFaits } from "@/components/admin/faits";

export const FAITS_FICHE = declarerFaits("sponsors-fiche", {
  "action-refusee": (messages: string) => ({
    type: "erreur",
    titre: "L’action n’a pas été faite",
    detail: messages,
  }),
  "identite-enregistree": {
    type: "succes",
    titre: "Fiche modifiée",
    detail: "Les informations de l’entreprise sont à jour.",
  },
  "logo-envoye": (visible: boolean) => ({
    type: "succes",
    titre: "Logo enregistré",
    detail: visible
      ? "Il est visible sur le site public. Vérifiez son aperçu sur fond blanc."
      : "Vérifiez son aperçu sur fond blanc. Le public ne le voit pas encore.",
  }),
  "logo-refuse": (messages: string) => ({
    type: "erreur",
    titre: "Le logo n’a pas été envoyé",
    detail: messages,
  }),
  "logo-retire": {
    type: "succes",
    titre: "Logo retiré",
    detail: "Sans logo, l’entreprise n’apparaît pas sur le site public.",
  },
  "engagement-enregistre": {
    type: "succes",
    titre: "Engagement enregistré",
    detail: "Les totaux de l’entreprise sont à jour.",
  },
  "engagement-supprime": {
    type: "succes",
    titre: "Engagement supprimé",
    detail: "Vous pouvez en définir un nouveau à tout moment.",
  },
  "versement-planifie": {
    type: "succes",
    titre: "Versement planifié",
    detail: "Il figure dans l’échéancier. Saisissez la réception quand l’argent arrive.",
  },
  "versement-modifie": {
    type: "succes",
    titre: "Échéance modifiée",
    detail: "L’échéancier est à jour.",
  },
  "versement-supprime": {
    type: "succes",
    titre: "Versement supprimé",
    detail: "Il ne figure plus dans l’échéancier.",
  },
  "reception-enregistree": (justificatif: boolean) => ({
    type: "succes",
    titre: "Réception enregistrée",
    detail: justificatif
      ? "Elle compte « en attente » jusqu’à sa validation par un autre compte habilité."
      : "Joignez maintenant le justificatif vous-même. Un autre compte habilité devra ensuite valider le versement.",
  }),
  "versement-valide": {
    type: "succes",
    titre: "Versement validé",
    detail: "Il compte maintenant dans le montant encaissé.",
  },
  "versement-change": {
    type: "erreur",
    titre: "Le versement a changé",
    detail:
      "Il a été modifié depuis son affichage\u00A0: rien n’a été fait. Relisez-le, puis recommencez.",
  },
  "versement-annule": {
    type: "succes",
    titre: "Versement annulé",
    detail: "Il reste visible avec son motif, mais ne compte plus dans aucun total.",
  },
  "affichage-retire": {
    type: "succes",
    titre: "Entreprise retirée de l’affichage",
    detail: "Elle n’apparaît plus sur le site public.",
  },
  "affichage-remis": (visible: boolean) => ({
    type: "succes",
    titre: "Entreprise remise à l’affichage",
    detail: visible
      ? "Elle est de nouveau visible sur le site public."
      : "Elle apparaîtra sur le site public une fois confirmée et dotée d’un logo.",
  }),
});
