// Courriels de rappel aux comptes du comité, en texte seul. Aucun montant : seuls des
// titres d'activité, des commissions et des dates y figurent.
import type { Courriel } from "./mailer";

export interface ActiviteRappelee {
  titre: string;
  commission: string;
  /** Jour déjà mis en forme (« 3 mars 2027 »), ou `null`. */
  echeance: string | null;
}

interface Destinataire {
  email: string;
  nom: string;
}

/** Une saisie libre tient sur une ligne : elle ne peut pas imiter le reste du message. */
const ligne = (valeur: string) => valeur.replace(/\s+/g, " ").trim();

function composer(
  destinataire: Destinataire,
  type: NonNullable<Courriel["type"]>,
  sujet: string,
  corps: string[],
): Courriel {
  const adresseSite = process.env.APP_URL?.trim().replace(/\/+$/, "");
  return {
    type,
    a: destinataire.email,
    sujet: ligne(sujet),
    texte: [
      `Bonjour ${ligne(destinataire.nom)},`,
      "",
      ...corps,
      "",
      adresseSite
        ? `Espace du comité\u00A0: ${adresseSite}/admin`
        : "Retrouvez le détail dans l’espace du comité.",
      "Vous pouvez désactiver ces rappels dans vos préférences de notification.",
      "",
      "Le comité d’organisation",
    ].join("\n"),
  };
}

const fiche = ({ titre, commission, echeance }: ActiviteRappelee) => [
  `Activité\u00A0: ${ligne(titre)}`,
  `Commission\u00A0: ${commission}`,
  `Échéance\u00A0: ${echeance ?? "non fixée"}`,
];

export function gabaritActiviteAttribuee(d: Destinataire, a: ActiviteRappelee): Courriel {
  return composer(d, "rappel-activite-attribuee", `Activité attribuée\u00A0: ${a.titre}`, [
    "Une activité vous a été attribuée.",
    "",
    ...fiche(a),
  ]);
}

export function gabaritEcheanceSeptJours(
  d: Destinataire,
  a: ActiviteRappelee,
  joursRestants: number,
): Courriel {
  return composer(
    d,
    "rappel-echeance-sept-jours",
    `Échéance dans ${joursRestants} jours\u00A0: ${a.titre}`,
    [`L’échéance d’une activité arrive dans ${joursRestants} jours.`, "", ...fiche(a)],
  );
}

/** `joursRestants` vaut 1, ou 0 quand le rappel de la veille n'a pas pu partir. */
export function gabaritEcheanceDemain(
  d: Destinataire,
  a: ActiviteRappelee,
  joursRestants: number,
): Courriel {
  const quand = joursRestants === 0 ? "aujourd’hui" : "demain";
  return composer(d, "rappel-echeance-demain", `Échéance ${quand}\u00A0: ${a.titre}`, [
    `L’échéance d’une activité arrive ${quand}.`,
    "",
    ...fiche(a),
  ]);
}

const RETARDS_DETAILLES = 20;

export function gabaritRecapitulatifRetards(
  d: Destinataire,
  activites: ActiviteRappelee[],
): Courriel {
  const total = activites.length;
  const reste = total - RETARDS_DETAILLES;
  return composer(
    d,
    "rappel-recapitulatif-retards",
    `Récapitulatif hebdomadaire\u00A0: ${total} activité(s) en retard`,
    [
      `Activités en retard qui vous concernent\u00A0: ${total}.`,
      "",
      ...activites
        .slice(0, RETARDS_DETAILLES)
        .map((a) => `- ${ligne(a.titre)} (${a.commission}), échéance\u00A0: ${a.echeance}`),
      ...(reste > 0 ? [`- et ${reste} autre(s).`] : []),
    ],
  );
}
