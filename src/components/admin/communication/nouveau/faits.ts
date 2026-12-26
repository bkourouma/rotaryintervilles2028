import { declarerFaits } from "../../faits";
import { accorder, formatDateHeure } from "../../format";

export const FAITS_NOUVEAU = declarerFaits("communication-nouveau", {
  enregistre: {
    type: "information",
    titre: "Message enregistré en brouillon",
    detail: "Rien n’est parti. Vérifiez ci-dessous à qui il s’adresse, puis envoyez ou planifiez.",
  },
  essaiEnvoye: {
    type: "succes",
    titre: "Essai envoyé",
    detail: "Il part vers votre adresse de connexion, avec des valeurs d’exemple. Personne d’autre ne le reçoit.",
  },
  lance: (destinataires: number, ecartes: number) => ({
    type: "succes",
    titre: "Envoi lancé",
    detail: `${accorder(destinataires, "destinataire")}, ${accorder(ecartes, "écarté")}. Cette page suit l’envoi ligne par ligne.`,
  }),
  liensPrets: (destinataires: number, ecartes: number) => ({
    type: "succes",
    titre: "Liens WhatsApp prêts",
    detail: `${accorder(destinataires, "message")} à envoyer depuis votre WhatsApp, ${accorder(ecartes, "écarté")}. Rien n’est encore parti.`,
  }),
  planifie: (quand: Date, destinataires: number) => ({
    type: "succes",
    titre: "Envoi planifié",
    detail: `Prévu le ${formatDateHeure(quand)}, heure de Daloa. ${accorder(destinataires, "destinataire")} à ce jour ; le nombre sera recalculé à ce moment.`,
  }),
  nonLance: (raison: string) => ({
    type: "erreur",
    titre: "Envoi non lancé",
    detail: raison,
  }),
  dejaLance: {
    type: "information",
    titre: "Ce message n’est plus un brouillon",
    detail: "Il a déjà été envoyé, planifié ou annulé. Rien n’est parti une seconde fois.",
  },
});
