// Inscriptions individuelles et de groupe. Module pur, importable côté formulaire.
// Aucun champ de montant : les montants envoyés par le client sont retirés.
import { z } from "zod";

import {
  caseACocherSchema,
  choix,
  emailSchema,
  erreurDeType,
  facultatif,
  referenceSchema,
  telephoneSchema,
  texte,
} from "./commun";
import {
  CODES_FORMULE,
  HEBERGEMENTS,
  JOURS_ARRIVEE,
  MODES_TRANSPORT,
  QUALITES,
  TAILLES_TSHIRT,
  TYPES_DOSSIER,
  type CodeFormule,
  type Qualite,
} from "./constantes";

export const PARTICIPANTS_MIN_GROUPE = 2;
export const PARTICIPANTS_MAX_GROUPE = 50;
export const CLE_IDEMPOTENCE_INVALIDE =
  "Cette demande n’est pas valide. Rechargez la page puis recommencez.";
export const MESSAGE_FORMULE_ROTARACT =
  "La formule Rotaractien est réservée aux Rotaractiens.";

/** La formule ROTARACT n'est permise qu'à la qualité ROTARACTIEN. */
export function formuleAutorisee(qualite: Qualite, formule: CodeFormule): boolean {
  return formule !== "ROTARACT" || qualite === "ROTARACTIEN";
}

const champsParticipant = z.object(
  {
    nom: texte(2, 80),
    prenoms: texte(2, 120),
    email: emailSchema,
    telephone: telephoneSchema,
    qualite: choix(QUALITES),
    club: texte(2, 120),
    fonctionClub: facultatif(texte(2, 80)),
    formule: choix(CODES_FORMULE),
    tailleTshirt: choix(TAILLES_TSHIRT),
    restrictionsAlimentaires: facultatif(texte(1, 300)),
    jourArrivee: choix(JOURS_ARRIVEE),
    modeTransport: choix(MODES_TRANSPORT),
    hebergement: choix(HEBERGEMENTS),
    besoinNavette: caseACocherSchema,
    sortieAgroforesterie: caseACocherSchema,
    apresMidiBogats: caseACocherSchema,
    /** Accord pour les messages d'information ; absent vaut « non ». */
    accordInformation: caseACocherSchema,
  },
  { error: erreurDeType() },
);

/**
 * Clé d'idempotence : valeur aléatoire (UUID, p. ex.) tirée par le formulaire.
 * Un second envoi avec la même clé ne crée rien. Vide vaut « absente ».
 */
export const cleIdempotenceSchema = facultatif(
  z
    .string({ error: CLE_IDEMPOTENCE_INVALIDE })
    .regex(/^[A-Za-z0-9_-]{16,64}$/, { error: CLE_IDEMPOTENCE_INVALIDE }),
);

export const participantSchema = champsParticipant.refine(
  (p) => formuleAutorisee(p.qualite, p.formule),
  {
    path: ["formule"],
    error: MESSAGE_FORMULE_ROTARACT,
    // Vérifiée même si d'autres champs sont en erreur.
    when: (contexte) =>
      champsParticipant.pick({ qualite: true, formule: true }).safeParse(contexte.value)
        .success,
  },
);

export const payeurSchema = z.object(
  {
    nom: texte(2, 80),
    prenoms: texte(2, 120),
    email: emailSchema,
    telephone: telephoneSchema,
    /** Accord pour les messages d'information ; absent vaut « non ». */
    accordInformation: caseACocherSchema,
  },
  { error: erreurDeType() },
);

export const dossierSchema = z
  .object(
    {
      type: choix(TYPES_DOSSIER),
      payeur: payeurSchema,
      participants: z
        .array(participantSchema, { error: erreurDeType() })
        .max(PARTICIPANTS_MAX_GROUPE, {
          error: `Un groupe compte au plus ${PARTICIPANTS_MAX_GROUPE} participants.`,
          abort: true,
        }),
      cleIdempotence: cleIdempotenceSchema,
    },
    { error: erreurDeType() },
  )
  .superRefine((dossier, contexte) => {
    const nombre = dossier.participants.length;
    if (dossier.type === "INDIVIDUELLE" && nombre !== 1) {
      contexte.addIssue({
        code: "custom",
        path: ["participants"],
        message: "Une inscription individuelle concerne exactement un participant.",
      });
    }
    if (dossier.type === "GROUPE" && nombre < PARTICIPANTS_MIN_GROUPE) {
      contexte.addIssue({
        code: "custom",
        path: ["participants"],
        message: `Un groupe compte au moins ${PARTICIPANTS_MIN_GROUPE} participants.`,
      });
    }
  });

export const rechercheSchema = z.object(
  { reference: referenceSchema, email: emailSchema },
  { error: erreurDeType() },
);

// La règle ROTARACT dépend de la qualité enregistrée : au service de l'appliquer
// avec `formuleAutorisee`.
export const changementFormuleSchema = z.object(
  {
    reference: referenceSchema,
    email: emailSchema,
    participantId: texte(1, 64),
    formule: choix(CODES_FORMULE),
  },
  { error: erreurDeType() },
);

export type DonneesParticipant = z.output<typeof participantSchema>;
export type DonneesDossier = z.output<typeof dossierSchema>;
export type DonneesRecherche = z.output<typeof rechercheSchema>;
export type DonneesChangementFormule = z.output<typeof changementFormuleSchema>;
