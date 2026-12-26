// Calculs et mises en forme du tableau de bord. Module pur.
import type { PaiementAVerifier } from "@/server/admin/paiements";
import type { Compte, Statistiques } from "@/server/admin/statistiques";
import {
  CODES_FORMULE,
  LIBELLES_CODE_FORMULE,
  type CodeFormule,
} from "@/server/validation/constantes";

import { accorder } from "../format";

const HEURE = 3_600_000;

/** Âge d’une demande, en heures le premier jour puis en jours révolus. */
export function formatAnciennete(depuis: Date, maintenant: Date): string {
  const heures = Math.floor((maintenant.getTime() - depuis.getTime()) / HEURE);
  if (heures < 1) return "depuis moins d’une heure";
  if (heures < 24) return `depuis ${accorder(heures, "heure")}`;
  return `depuis ${accorder(Math.floor(heures / 24), "jour")}`;
}

/** Somme en jeu : montant annoncé quand il est connu, sinon montant demandé. */
export function sommeAVerifier(
  paiements: readonly Pick<PaiementAVerifier, "montantFcfa" | "montantRecuFcfa">[],
): number {
  return paiements.reduce((somme, p) => somme + (p.montantRecuFcfa ?? p.montantFcfa), 0);
}

export interface LigneFormule {
  code: CodeFormule;
  libelle: string;
  compte: Compte;
}

/** Une ligne par formule, dans l’ordre des tarifs. */
export function lignesFormules({ parFormule }: Statistiques["participants"]): LigneFormule[] {
  return CODES_FORMULE.map((code) => ({
    code,
    libelle: LIBELLES_CODE_FORMULE[code],
    compte: parFormule[code],
  }));
}

/** Participants de dossiers annulés, absents des totaux ; `null` s’il n’y en a aucun. */
export function phraseAnnules(participants: Statistiques["participants"]): string | null {
  const annules = lignesFormules(participants).filter((l) => l.compte.parStatut.ANNULE > 0);
  if (annules.length === 0) return null;
  const detail = annules.map((l) => `${l.libelle} : ${l.compte.parStatut.ANNULE}`);
  return `Dossiers annulés, non comptés ci-dessus. ${detail.join(", ")}.`;
}
