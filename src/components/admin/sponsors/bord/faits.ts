// Faits annoncés par les demandes reçues et les réglages des sponsors.
import { declarerFaits } from "@/components/admin/faits";

export const FAITS_BORD = declarerFaits("sponsors-bord", {
  "demande-convertie": {
    type: "succes",
    titre: "Demande convertie",
    detail: "L’entreprise et son contact sont enregistrés.",
  },
  "demande-rattachee": {
    type: "succes",
    titre: "Demande rattachée",
    detail: "Elle est jointe à une entreprise qui existait déjà.",
  },
  "objectif-enregistre": {
    type: "succes",
    titre: "Objectif enregistré",
    detail: "Le tableau de bord en tient compte.",
  },
  "objectif-retire": {
    type: "succes",
    titre: "Objectif retiré",
    detail: "Aucun pourcentage ne sera affiché.",
  },
  "habilitation-accordee": {
    type: "succes",
    titre: "Habilitation accordée",
    detail: "Ce compte a maintenant accès au détail des sponsors.",
  },
  "habilitation-retiree": {
    type: "succes",
    titre: "Habilitation retirée",
    detail: "Ce compte n’est plus habilité « sponsoring ».",
  },
  "ordre-enregistre": {
    type: "succes",
    titre: "Ordre enregistré",
    detail: "Le site public suit ce nouvel ordre.",
  },
  "ordre-refuse": {
    type: "erreur",
    titre: "Ordre non modifié",
    detail: "La liste a changé ou l’enregistrement a échoué. Vérifiez-la, puis recommencez.",
  },
});
