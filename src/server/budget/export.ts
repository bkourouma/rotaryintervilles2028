// CSV d'un compte rendu, courant ou arrêté. Il ne reçoit qu'un compte rendu DÉJÀ filtré :
// sans les clés `parEntreprise`, aucun nom d'entreprise n'est écrit.
import { composerCsv, type Cellule } from "@/server/admin/csv";

import type { CompteRendu } from "./calcul/compte-rendu";
import { LIBELLES_TYPE_RECETTE_PREVUE } from "./constantes";

const ENTETES = [
  "Rubrique",
  "Commission ou catégorie",
  "Libellé",
  "Prévu (FCFA)",
  "Réalisé ou engagé (FCFA)",
  "Payé (FCFA)",
  "Reste (FCFA)",
  "Remboursé (FCFA)",
];

export function composerCsvCompteRendu(
  cr: CompteRendu,
  arrete?: { date: string },
): { contenu: string; lignes: number } {
  const lignes: Cellule[][] = [];
  if (arrete) lignes.push(["Arrêté des comptes au", arrete.date]);
  const { prevuRealise, recettes, horsTresorerie, depenses } = cr;

  for (const l of prevuRealise.lignes) {
    const type = LIBELLES_TYPE_RECETTE_PREVUE[l.type];
    lignes.push(["Recettes", type, l.libelle, l.prevuFcfa, l.realiseFcfa]);
  }
  const { INSCRIPTION } = LIBELLES_TYPE_RECETTE_PREVUE;
  lignes.push(["Recettes", INSCRIPTION, "Trop-perçu", null, prevuRealise.tropPercuFcfa]);
  lignes.push([
    "Recettes",
    "Total",
    "",
    prevuRealise.totalPrevuFcfa,
    prevuRealise.totalRealiseFcfa,
  ]);
  for (const e of recettes.sponsoring.parEntreprise ?? []) {
    lignes.push(["Détail du sponsoring", "", e.nom, null, e.montantFcfa]);
  }

  const { apportsEnNature, encaisseSurAnnules } = horsTresorerie;
  lignes.push(["Hors trésorerie", "Apports en nature", "Total", null, apportsEnNature.totalFcfa]);
  for (const e of apportsEnNature.parEntreprise ?? []) {
    lignes.push(["Hors trésorerie", "Apports en nature", e.nom, null, e.montantFcfa]);
  }
  lignes.push([
    "Hors trésorerie",
    "Encaissé sur dossiers annulés, à étudier",
    "Total",
    null,
    encaisseSurAnnules.totalFcfa,
  ]);

  for (const c of depenses.commissions) {
    for (const l of c.lignes) {
      lignes.push([
        "Dépenses",
        c.nom,
        l.libelle,
        l.prevuFcfa,
        l.engageFcfa,
        l.payeFcfa,
        l.resteFcfa,
      ]);
    }
  }
  const t = depenses.total;
  lignes.push(["Dépenses", "Total", "", t.prevuFcfa, t.engageFcfa, t.payeFcfa, t.resteFcfa]);
  for (const d of cr.payeesPuisAnnulees.depenses) {
    lignes.push([
      "Payée puis annulée : remboursement à suivre",
      d.commissionNom,
      d.libelle,
      null,
      null,
      d.montantFcfa,
      d.resteARembourserFcfa,
      d.rembourseFcfa,
    ]);
  }
  lignes.push(["Résultat", "Réalisé", "", null, cr.resultat.realiseFcfa]);
  lignes.push(["Résultat", "Après engagements", "", null, cr.resultat.apresEngagementsFcfa]);

  const completes = lignes.map((l) => ENTETES.map((_, i) => l[i] ?? null));
  return { contenu: composerCsv(ENTETES, completes), lignes: completes.length };
}
