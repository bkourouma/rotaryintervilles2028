// Import des lignes prévisionnelles : « commission ; libellé ; montant prévu ».
// Tout ou rien : à la moindre erreur, aucune ligne n'est créée. Une ligne déjà
// enregistrée n'est jamais modifiée.
import { normaliser } from "@/server/admin/recherche";
import { db } from "@/server/db";
import { journaliser } from "@/server/journal";
import type { Erreurs } from "@/server/types";

import { exiger, peutImporterBudget, type Profil } from "../droits";
import { nomCommission, trouverCommission, type CommissionId } from "../referentiel";
import { montantPrevuFcfaSchema, titreSchema } from "../validation/commun";
import { MAX_LIGNES_IMPORT } from "../validation/budget";
import { lireCsv, type Enregistrement } from "./csv";
import { cleLibelle } from "./lignes";

export interface BilanImport {
  /** Lignes créées. */
  creees: number;
  /** Lignes déjà enregistrées avec le même montant. */
  ignorees: number;
}

/** Clés `ligne.<numéro dans le fichier>`, ou `contenu` pour le fichier entier. */
export type ResultatImport = { bilan: BilanImport } | { erreurs: Erreurs };

interface LigneLue {
  numero: number;
  commission: CommissionId;
  libelle: string;
  montantPrevuFcfa: number;
}

const estEntete = ({ cellules }: Enregistrement) => normaliser(cellules[0]) === "commission";

function analyser({ ligne, cellules, inacheve }: Enregistrement): LigneLue | string[] {
  if (inacheve) return ["Un guillemet ouvert n’est pas refermé."];
  // Excel ajoute volontiers des colonnes vides en fin de ligne.
  if (cellules.length < 3 || cellules.slice(3).some((c) => c !== "")) {
    return ["La ligne doit avoir trois colonnes\u00A0: commission\u00A0; libellé\u00A0; montant prévu."];
  }
  const [saisieCommission, saisieLibelle, saisieMontant] = cellules;
  const erreurs: string[] = [];
  if (cellules.some((c) => c.includes("\uFFFD"))) {
    erreurs.push("Caractères illisibles\u00A0: enregistrez le fichier au format CSV UTF-8.");
  }
  const commission = trouverCommission(saisieCommission);
  if (!commission) erreurs.push(`Commission inconnue\u00A0: «\u00A0${saisieCommission.slice(0, 60)}\u00A0».`);
  const libelle = titreSchema.safeParse(saisieLibelle);
  if (!libelle.success) erreurs.push(`Libellé\u00A0: ${libelle.error.issues[0].message}`);
  const montant = montantPrevuFcfaSchema.safeParse(saisieMontant);
  if (!montant.success) erreurs.push(`Montant prévu\u00A0: ${montant.error.issues[0].message}`);
  if (erreurs.length > 0 || !commission || !libelle.success || !montant.success) return erreurs;
  return { numero: ligne, commission, libelle: libelle.data, montantPrevuFcfa: montant.data };
}

export async function importer(profil: Profil, contenu: string): Promise<ResultatImport> {
  exiger(peutImporterBudget(profil));
  const enregistrements = lireCsv(contenu);
  if (enregistrements.length > 0 && estEntete(enregistrements[0])) enregistrements.shift();
  if (enregistrements.length === 0) {
    return { erreurs: { contenu: ["Le fichier ne contient aucune ligne de budget."] } };
  }
  if (enregistrements.length > MAX_LIGNES_IMPORT) {
    return {
      erreurs: { contenu: [`Le fichier dépasse ${MAX_LIGNES_IMPORT} lignes de budget.`] },
    };
  }

  return db.$transaction(async (tx): Promise<ResultatImport> => {
    const existantes = new Map(
      (
        await tx.ligneBudget.findMany({
          select: { commission: true, libelle: true, montantPrevuFcfa: true },
        })
      ).map((l) => [`${l.commission}\n${cleLibelle(l.libelle)}`, l.montantPrevuFcfa]),
    );
    const erreurs: Erreurs = {};
    const vues = new Map<string, number>();
    const aCreer: LigneLue[] = [];
    let ignorees = 0;

    for (const enregistrement of enregistrements) {
      const lue = analyser(enregistrement);
      const champ = `ligne.${enregistrement.ligne}`;
      if (Array.isArray(lue)) {
        erreurs[champ] = lue;
        continue;
      }
      const cle = `${lue.commission}\n${cleLibelle(lue.libelle)}`;
      const premiere = vues.get(cle);
      if (premiere !== undefined) {
        erreurs[champ] = [`Même commission et même libellé qu’à la ligne ${premiere}.`];
        continue;
      }
      vues.set(cle, lue.numero);
      const montantExistant = existantes.get(cle);
      if (montantExistant === undefined) aCreer.push(lue);
      else if (montantExistant === lue.montantPrevuFcfa) ignorees += 1;
      else {
        erreurs[champ] = [
          `Ce libellé existe déjà pour la commission ${nomCommission(lue.commission)} avec un autre montant\u00A0: modifiez la ligne dans l’application.`,
        ];
      }
    }
    if (Object.keys(erreurs).length > 0) return { erreurs };

    if (aCreer.length > 0) {
      await tx.ligneBudget.createMany({
        data: aCreer.map(({ commission, libelle, montantPrevuFcfa }) => ({
          commission,
          libelle,
          montantPrevuFcfa,
          auteurId: profil.id,
        })),
      });
    }
    await journaliser(
      {
        acteur: profil.id,
        action: "IMPORT_BUDGET",
        cible: "budget",
        details: `${aCreer.length} ligne(s) créée(s)\u00A0; ${ignorees} ignorée(s)`,
      },
      tx,
    );
    return { bilan: { creees: aCreer.length, ignorees } };
  });
}
