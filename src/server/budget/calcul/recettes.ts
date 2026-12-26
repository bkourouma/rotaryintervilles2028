// LE calcul des recettes, en entiers FCFA : tableau de bord, trésorerie, compte rendu et
// arrêté passent tous par `encaissements`. Module pur.
//
// - inscriptions et cotisations : paiements CONFIRME, montant reçu quand il est connu ;
// - dossiers et clubs ANNULÉS : sommes à part, ni recettes ni trésorerie ;
// - sponsoring : versements validés, non annulés, à la date de réception ;
// - apports en nature : à part, hors trésorerie ;
// - recettes saisies à la main : validées et non annulées.
import { aujourdhui } from "@/server/projet/dates";
import { CODES_FORMULE, type CodeFormule } from "@/server/validation/constantes";

import type { Donnees } from "./donnees";

export type SourceRecette = "INSCRIPTION" | "COTISATION_CLUB" | "SPONSORING" | "AUTRE";

export interface Encaissement {
  date: string;
  montantFcfa: number;
  source: SourceRecette;
  /** INSCRIPTION : répartition par formule, hors trop-perçu. */
  formules?: Partial<Record<CodeFormule, number>>;
  tropPercuFcfa?: number;
  /** SPONSORING. */
  entreprise?: { id: string; nom: string };
  /** AUTRE. */
  categorieId?: string;
}

export interface Apport {
  entrepriseId: string;
  nom: string;
  montantFcfa: number;
}

export interface Encaissements {
  encaissements: Encaissement[];
  surAnnules: { inscriptionsFcfa: number; cotisationsFcfa: number };
  apportsEnNature: Apport[];
}

/** Jour d'un paiement : confirmation, sinon décision du comité, sinon création. */
export function jourPaiement(paiement: {
  confirmeLe: Date | null;
  valideLe: Date | null;
  createdAt: Date;
}): string {
  return aujourdhui(paiement.confirmeLe ?? paiement.valideLe ?? paiement.createdAt);
}

/** Répartit `montant` au prorata des tarifs : entiers, plus fort reste, somme exacte. */
export function ventiler(
  montant: number,
  participants: readonly { formule: CodeFormule; tarifFcfa: number }[],
): Partial<Record<CodeFormule, number>> {
  const poids = CODES_FORMULE.map((formule) => ({
    formule,
    poids: participants.reduce((s, p) => (p.formule === formule ? s + p.tarifFcfa : s), 0),
  })).filter((p) => p.poids > 0);
  const total = poids.reduce((s, p) => s + p.poids, 0);
  const parts = poids.map((p) => ({
    formule: p.formule,
    part: Math.floor((montant * p.poids) / total),
    reste: (montant * p.poids) % total,
  }));
  let manque = montant - parts.reduce((s, p) => s + p.part, 0);
  // Tri stable : à reste égal, l'ordre des formules l'emporte.
  for (const p of [...parts].sort((a, b) => b.reste - a.reste)) {
    if (manque <= 0) break;
    p.part += 1;
    manque -= 1;
  }
  return Object.fromEntries(parts.map((p) => [p.formule, p.part]));
}

/** `jusquAu` (inclus) ne retient que les opérations datées jusqu'à ce jour. */
export function encaissements(donnees: Donnees, jusquAu?: string): Encaissements {
  const retenu = (jour: string) => jusquAu === undefined || jour <= jusquAu;
  const liste: Encaissement[] = [];
  const surAnnules = { inscriptionsFcfa: 0, cotisationsFcfa: 0 };

  // Dans l'ordre des dates : le trop-perçu est porté par les derniers paiements.
  const paiements = donnees.paiements
    .map((p) => ({ ...p, jour: jourPaiement(p), montant: p.montantRecuFcfa ?? p.montantFcfa }))
    .filter((p) => retenu(p.jour))
    .sort((a, b) => a.jour.localeCompare(b.jour) || a.id.localeCompare(b.id));
  const dejaRecu = new Map<string, number>();
  for (const { jour, montant, dossier, inscriptionClub } of paiements) {
    if (dossier) {
      if (dossier.statut === "ANNULE") {
        surAnnules.inscriptionsFcfa += montant;
        continue;
      }
      const avant = dejaRecu.get(dossier.id) ?? 0;
      dejaRecu.set(dossier.id, avant + montant);
      const du = dossier.participants.length > 0 ? dossier.montantTotalFcfa : 0;
      const couvert = Math.min(montant, Math.max(du - avant, 0));
      liste.push({
        date: jour,
        montantFcfa: montant,
        source: "INSCRIPTION",
        formules: couvert > 0 ? ventiler(couvert, dossier.participants) : {},
        tropPercuFcfa: montant - couvert,
      });
    } else if (inscriptionClub) {
      if (inscriptionClub.statut === "ANNULE") surAnnules.cotisationsFcfa += montant;
      else liste.push({ date: jour, montantFcfa: montant, source: "COTISATION_CLUB" });
    }
  }

  for (const v of donnees.versements) {
    if (v.valideParId === null || v.annuleLe !== null) continue;
    if (v.dateReception === null || !retenu(v.dateReception)) continue;
    liste.push({
      date: v.dateReception,
      montantFcfa: v.montantRecuFcfa ?? 0,
      source: "SPONSORING",
      entreprise: { id: v.entreprise.id, nom: v.entreprise.raisonSociale },
    });
  }

  for (const r of donnees.recettes) {
    if (r.valideeParId === null || r.annuleeLe !== null || !retenu(r.date)) continue;
    liste.push({
      date: r.date,
      montantFcfa: r.montantFcfa,
      source: "AUTRE",
      categorieId: r.categorieId,
    });
  }

  const apportsEnNature = donnees.apports
    .filter((a) => retenu(aujourdhui(a.entreprise.etapeLe)))
    .map((a) => ({
      entrepriseId: a.entreprise.id,
      nom: a.entreprise.raisonSociale,
      montantFcfa: a.valeurEstimeeFcfa ?? 0,
    }))
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));

  return { encaissements: liste, surAnnules, apportsEnNature };
}
