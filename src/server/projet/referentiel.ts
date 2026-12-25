// Référentiel des pôles et commissions. Module pur, importable côté formulaire.
//
// Les identifiants sont enregistrés en base : ne JAMAIS en modifier un. Un nom qui
// change dans `src/content/comite.ts` se recopie ici, sans toucher à l'identifiant
// (un test échoue tant que les deux listes diffèrent).
import { normaliser } from "@/server/admin/recherche";

export const POLES = [
  { id: "strategie-mobilisation-gouvernance", nom: "Stratégie, mobilisation & gouvernance" },
  { id: "contenu-impact-protocole", nom: "Contenu, impact & protocole" },
  { id: "logistique-exploitation-securite", nom: "Logistique, exploitation & sécurité" },
  { id: "hospitalite-rayonnement", nom: "Hospitalité & rayonnement" },
] as const;

export type PoleId = (typeof POLES)[number]["id"];

export const COMMISSIONS = [
  {
    id: "gouvernance-conformite",
    nom: "Gouvernance & conformité",
    pole: "strategie-mobilisation-gouvernance",
  },
  {
    id: "administration-secretariat",
    nom: "Administration & secrétariat",
    pole: "strategie-mobilisation-gouvernance",
  },
  { id: "finances", nom: "Finances", pole: "strategie-mobilisation-gouvernance" },
  {
    id: "sponsoring-partenariats",
    nom: "Sponsoring & partenariats",
    pole: "strategie-mobilisation-gouvernance",
  },
  {
    id: "communication-marketing",
    nom: "Communication & marketing",
    pole: "strategie-mobilisation-gouvernance",
  },
  {
    id: "action-interet-public",
    nom: "Action d’intérêt public",
    pole: "contenu-impact-protocole",
  },
  { id: "scientifique", nom: "Scientifique", pole: "contenu-impact-protocole" },
  { id: "protocole", nom: "Protocole", pole: "contenu-impact-protocole" },
  {
    id: "logistique-technique",
    nom: "Logistique & technique",
    pole: "logistique-exploitation-securite",
  },
  { id: "transport", nom: "Transport", pole: "logistique-exploitation-securite" },
  { id: "accueil-hebergement", nom: "Accueil & hébergement", pole: "hospitalite-rayonnement" },
  { id: "gala-restauration", nom: "Gala & restauration", pole: "hospitalite-rayonnement" },
  { id: "tourisme-decouverte", nom: "Tourisme & découverte", pole: "hospitalite-rayonnement" },
] as const satisfies readonly { id: string; nom: string; pole: PoleId }[];

export type CommissionId = (typeof COMMISSIONS)[number]["id"];

export const IDS_COMMISSION = COMMISSIONS.map(({ id }) => id) as [
  CommissionId,
  ...CommissionId[],
];

/** Libellé d'un jalon sans commission ; une réunion sans commission est plénière. */
export const LIBELLE_TRANSVERSAL = "Transversal";
export const LIBELLE_PLENIERE = "Plénière";

const parId = new Map<string, (typeof COMMISSIONS)[number]>(
  COMMISSIONS.map((commission) => [commission.id, commission]),
);

export function estCommission(id: string): id is CommissionId {
  return parId.has(id);
}

/** Nom affichable ; un identifiant inconnu est renvoyé tel quel. */
export function nomCommission(id: string): string {
  return parId.get(id)?.nom ?? id;
}

export function commissionsDuPole(pole: PoleId): CommissionId[] {
  return COMMISSIONS.filter((commission) => commission.pole === pole).map(({ id }) => id);
}

const cleNom = (nom: string) => normaliser(nom).replace(/\s*(?:&|\bet\b)\s*/g, " & ");

const parNom = new Map<string, CommissionId>(
  COMMISSIONS.flatMap(({ id, nom }) => [
    [id, id],
    [cleNom(nom), id],
  ]),
);

/**
 * Retrouve une commission d'après une saisie libre (import CSV) : identifiant ou nom,
 * sans tenir compte de la casse, des accents, ni de « & » écrit « et ».
 */
export function trouverCommission(saisie: string): CommissionId | null {
  return parNom.get(cleNom(saisie)) ?? null;
}
