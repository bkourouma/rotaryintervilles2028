// Saisie conservée le temps de la session du navigateur. Ne lève jamais.
import {
  CODES_FORMULE,
  HEBERGEMENTS,
  JOURS_ARRIVEE,
  MODES_TRANSPORT,
  QUALITES,
  TAILLES_TSHIRT,
  TYPES_DOSSIER,
} from "@/server/validation/constantes";
import { PARTICIPANTS_MAX_GROUPE } from "@/server/validation/inscription";

import {
  CHAMPS_IDENTITE,
  participantVierge,
  type Etape,
  type Saisie,
} from "./saisie";
import { etapeAccessible } from "./validation";

export const CLE_PARCOURS = "daloa2028.inscription.parcours";
const VERSION = 1;

export type Stockage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function stockageSession(): Stockage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

const CHOIX: Record<string, readonly string[]> = {
  qualite: QUALITES,
  formule: CODES_FORMULE,
  tailleTshirt: TAILLES_TSHIRT,
  jourArrivee: JOURS_ARRIVEE,
  modeTransport: MODES_TRANSPORT,
  hebergement: HEBERGEMENTS,
};

function estObjet(valeur: unknown): valeur is Record<string, unknown> {
  return typeof valeur === "object" && valeur !== null && !Array.isArray(valeur);
}

function participantValide(valeur: unknown): boolean {
  if (!estObjet(valeur) || !/^p\d{1,9}$/.test(String(valeur.cle))) return false;
  return Object.entries(participantVierge(0)).every(([champ, modele]) => {
    const lu = valeur[champ];
    if (typeof lu !== typeof modele) return false;
    return !(champ in CHOIX) || lu === "" || CHOIX[champ].includes(lu as string);
  });
}

/** Un accord absent ou illisible vaut « non » ; un brouillon qui n’en a pas reste lisible. */
function avecAccord(valeur: unknown): unknown {
  return estObjet(valeur)
    ? { ...valeur, accordInformation: valeur.accordInformation === true }
    : valeur;
}

function lireSaisie(valeur: unknown): Saisie | null {
  if (!estObjet(valeur)) return null;
  const { type, payeurParticipe, consentement, prochaineCle } = valeur;
  const payeur = avecAccord(valeur.payeur);
  const participants = Array.isArray(valeur.participants)
    ? valeur.participants.map(avecAccord)
    : null;
  if (type !== "" && !(TYPES_DOSSIER as readonly unknown[]).includes(type)) return null;
  if (!estObjet(payeur) || !CHAMPS_IDENTITE.every((c) => typeof payeur[c] === "string")) {
    return null;
  }
  if (typeof payeurParticipe !== "boolean" || typeof consentement !== "boolean") return null;
  if (
    !Array.isArray(participants) ||
    participants.length < (type === "GROUPE" ? 2 : 1) ||
    participants.length > PARTICIPANTS_MAX_GROUPE ||
    !participants.every(participantValide)
  ) {
    return null;
  }
  const lus = participants as Saisie["participants"];
  if (new Set(lus.map((p) => p.cle)).size !== lus.length) return null;
  const suivante = Math.max(...lus.map((p) => Number(p.cle.slice(1)))) + 1;
  return {
    type: type as Saisie["type"],
    payeur: payeur as Saisie["payeur"],
    payeurParticipe,
    participants: lus,
    consentement,
    prochaineCle: Number.isSafeInteger(prochaineCle)
      ? Math.max(prochaineCle as number, suivante)
      : suivante,
  };
}

export function serialiser(saisie: Saisie, etape: Etape): string {
  return JSON.stringify({ version: VERSION, etape, saisie });
}

/** `null` si le contenu est absent, corrompu, d'une autre version ou d'une autre forme. */
export function deserialiser(texte: string | null): { saisie: Saisie; etape: Etape } | null {
  try {
    const lu: unknown = JSON.parse(texte ?? "null");
    if (!estObjet(lu) || lu.version !== VERSION) return null;
    const saisie = lireSaisie(lu.saisie);
    if (!saisie || !Number.isInteger(lu.etape) || (lu.etape as number) < 1) return null;
    const etape = Math.min(lu.etape as number, etapeAccessible(saisie)) as Etape;
    return { saisie, etape };
  } catch {
    return null;
  }
}

export function sauvegarderParcours(
  saisie: Saisie,
  etape: Etape,
  stockage: Stockage | null = stockageSession(),
): void {
  try {
    stockage?.setItem(CLE_PARCOURS, serialiser(saisie, etape));
  } catch {
    // Stockage plein ou refusé : la saisie reste en mémoire de la page.
  }
}

export function restaurerParcours(
  stockage: Stockage | null = stockageSession(),
): { saisie: Saisie; etape: Etape } | null {
  try {
    return deserialiser(stockage?.getItem(CLE_PARCOURS) ?? null);
  } catch {
    return null;
  }
}

export function effacerParcours(stockage: Stockage | null = stockageSession()): void {
  try {
    stockage?.removeItem(CLE_PARCOURS);
  } catch {
    // Rien à effacer si le stockage est indisponible.
  }
}
