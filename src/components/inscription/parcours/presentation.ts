// Ce que les écrans montrent d’une saisie : textes, comptes et repérage des erreurs. Pur.
import { formules, type Formule } from "@/content/formules";
import type { Erreurs } from "@/server/types";
import { telephoneSchema } from "@/server/validation/commun";
import {
  LIBELLES_CODE_FORMULE,
  LIBELLES_HEBERGEMENT,
  LIBELLES_JOUR_ARRIVEE,
  LIBELLES_MODE_TRANSPORT,
  LIBELLES_QUALITE,
  type CodeFormule,
} from "@/server/validation/constantes";
import { formuleAutorisee } from "@/server/validation/inscription";

import {
  CHAMPS_IDENTITE,
  participantEstPayeur,
  participantsInscrits,
  participantVierge,
  validerEtape,
  type Action,
  type Etape,
  type Identite,
  type ParticipantSaisie,
  type Saisie,
} from "./etat";

export function nomPersonne(identite: Pick<Identite, "nom" | "prenoms">, repli: string): string {
  return `${identite.prenoms.trim()} ${identite.nom.trim()}`.trim() || repli;
}

export function resumeQualite(p: ParticipantSaisie): string {
  return [p.qualite && LIBELLES_QUALITE[p.qualite], p.club.trim(), p.fonctionClub.trim()]
    .filter(Boolean)
    .join(" · ");
}

export function resumeSejour(p: ParticipantSaisie): string {
  return [
    p.jourArrivee && LIBELLES_JOUR_ARRIVEE[p.jourArrivee],
    p.modeTransport && LIBELLES_MODE_TRANSPORT[p.modeTransport],
    p.hebergement && LIBELLES_HEBERGEMENT[p.hebergement],
  ]
    .filter(Boolean)
    .join(" · ");
}

export function activites(p: ParticipantSaisie): string {
  const choix = [
    p.besoinNavette && "navette",
    p.sortieAgroforesterie && "sortie agroforesterie",
    p.apresMidiBogats && "après-midi à Bogats Beach",
  ].filter(Boolean);
  const texte = choix.join(", ");
  return texte && texte[0].toUpperCase() + texte.slice(1);
}

/** Le numéro tel que le serveur l’enregistre : l’indicatif compris se vérifie d’un coup d’œil. */
export function telephoneLisible(saisi: string): string {
  const lu = telephoneSchema.safeParse(saisi);
  if (!lu.success) return saisi.trim();
  const ivoirien = /^\+225(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(lu.data);
  return ivoirien ? `+225\u00A0${ivoirien.slice(1).join("\u00A0")}` : lu.data;
}

export function compterFormules(
  saisie: Saisie,
): { code: CodeFormule; libelle: string; nombre: number }[] {
  const inscrits = participantsInscrits(saisie);
  return formules
    .map(({ code }) => ({
      code,
      libelle: LIBELLES_CODE_FORMULE[code],
      nombre: inscrits.filter((p) => p.formule === code).length,
    }))
    .filter(({ nombre }) => nombre > 0);
}

/** Ce que contient une formule, puis sa remarque : la seconde ne remplace jamais le premier. */
export function detailFormule({ inclusions, remarque }: Formule): string {
  return `${inclusions.join(" + ")}.${remarque ? ` ${remarque}.` : ""}`;
}

/** La formule donnée à toutes les personnes qui y ont droit ; les autres gardent la leur. */
export function formulePourTous(saisie: Saisie, formule: CodeFormule): Action[] {
  return participantsInscrits(saisie)
    .filter((p) => p.formule !== formule && formuleAutorisee(p.qualite || "INVITE", formule))
    .map((p) => ({ type: "modifierParticipant", cle: p.cle, champs: { formule } }));
}

/** La sortie agroforesterie a lieu le jeudi : à signaler à qui arrive plus tard. */
export function sortieAvantArrivee(p: ParticipantSaisie): boolean {
  return p.sortieAgroforesterie && (p.jourArrivee === "VENDREDI" || p.jourArrivee === "SAMEDI");
}

const CHAMPS_PARTICIPANT = Object.keys(participantVierge(0)).filter(
  // La case d’accord n’affiche pas d’erreur : la sienne irait à l’erreur générale.
  (c) => c !== "cle" && c !== "accordInformation",
);
const CLE_PARTICIPANT = /^participants\.(\d+)\.(\w+)$/;

function aUnChamp(cle: string): boolean {
  if (cle === "type" || cle === "consentement") return true;
  const champ = CLE_PARTICIPANT.exec(cle)?.[2];
  if (champ) return CHAMPS_PARTICIPANT.includes(champ);
  return CHAMPS_IDENTITE.some((c) => cle === `payeur.${c}`);
}

/** Les erreurs sans champ à l’écran rejoignent l’erreur générale : aucune n’est perdue. */
export function rangerErreurs(erreurs: Erreurs): Erreurs {
  const rangees: Erreurs = {};
  for (const [cle, messages] of Object.entries(erreurs)) {
    const place = aUnChamp(cle) ? cle : "_global";
    rangees[place] = [...(rangees[place] ?? []), ...messages];
  }
  return rangees;
}

/** Rangs des fiches concernées. Les tailles de t-shirt ont leur propre liste, hors des fiches. */
export function rangsEnErreur(erreurs: Erreurs): Set<number> {
  const rangs = Object.keys(erreurs).flatMap((cle) => {
    const [, rang, champ] = CLE_PARTICIPANT.exec(cle) ?? [];
    return rang === undefined || champ === "tailleTshirt" ? [] : [Number(rang)];
  });
  return new Set(rangs);
}

/** À l’étape 2, le payeur participant est saisi hors de la liste des fiches. */
export function aUneFiche(saisie: Saisie, cle: string, etape: Etape): boolean {
  return saisie.type === "GROUPE" && !(etape === 2 && participantEstPayeur(saisie, cle));
}

/** Fiche de la première personne concernée par ces erreurs, à déplier. */
export function ficheEnErreur(saisie: Saisie, erreurs: Erreurs, etape: Etape): string | null {
  const rangs = rangsEnErreur(erreurs);
  const personne = saisie.participants.find(
    (p, rang) => rangs.has(rang) && aUneFiche(saisie, p.cle, etape),
  );
  return personne?.cle ?? null;
}

/** Fiche dépliée en arrivant sur une étape : la première à compléter. */
export function ficheACompleter(saisie: Saisie, etape: Etape): string | null {
  return ficheEnErreur(saisie, validerEtape(saisie, etape), etape);
}
