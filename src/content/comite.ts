import { A_VENIR, aVenir, type Renseignement } from "./commun";

export interface Fonction {
  fonction: string;
  responsable: string | null;
}

export interface Commission {
  nom: string;
  responsable: string | null;
}

export interface Pole {
  nom: string;
  commissions: Commission[];
}

export interface Sigle {
  sigle: string;
  signification: string;
}

// Aucun nom de personne n’est publié pour l’instant : tous les responsables sont null.
export const bureau: Fonction[] = [
  { fonction: "Président", responsable: null },
  { fonction: "Conseiller spécial", responsable: null },
  { fonction: "Président du comité d’organisation (PCO)", responsable: null },
  { fonction: "Vice-PCO", responsable: null },
  { fonction: "Coordination générale", responsable: null },
];

export const poles: Pole[] = [
  {
    nom: "Stratégie, mobilisation & gouvernance",
    commissions: [
      { nom: "Gouvernance & conformité", responsable: null },
      { nom: "Administration & secrétariat", responsable: null },
      { nom: "Finances", responsable: null },
      { nom: "Sponsoring & partenariats", responsable: null },
      { nom: "Communication & marketing", responsable: null },
    ],
  },
  {
    nom: "Contenu, impact & protocole",
    commissions: [
      { nom: "Action d’intérêt public", responsable: null },
      { nom: "Scientifique", responsable: null },
      { nom: "Protocole", responsable: null },
    ],
  },
  {
    nom: "Logistique, exploitation & sécurité",
    commissions: [
      { nom: "Logistique & technique", responsable: null },
      { nom: "Transport", responsable: null },
    ],
  },
  {
    nom: "Hospitalité & rayonnement",
    commissions: [
      { nom: "Accueil & hébergement", responsable: null },
      { nom: "Gala & restauration", responsable: null },
      { nom: "Tourisme & découverte", responsable: null },
    ],
  },
];

export const libelleResponsableAVenir = A_VENIR;

export const appuis: string[] = [
  "PAG et PP du club : orientation et conseils",
  "Anciens comités Intervilles : renfort",
  "Rotaractiens des Deux Plateaux : renfort",
];

export const sigles: Sigle[] = [
  { sigle: "PAG", signification: "Past Assistant Gouverneur" },
  { sigle: "PP", signification: "Past Président" },
  { sigle: "IPP", signification: "Immediate Past Président" },
  { sigle: "PCO", signification: "Président du comité d’organisation" },
];

export const relaisLocalDaloa: Renseignement = aVenir("À désigner");

export const transparence: string =
  "Un commissariat aux comptes indépendant contrôle les encaissements et les décaissements ; comptes certifiés à J+15.";
