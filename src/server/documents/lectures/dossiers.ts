// Espaces et arborescence des dossiers. Les compteurs ne portent que sur les documents
// visibles du compte.
import { db } from "@/server/db";
import { exiger } from "@/server/projet/droits";
import type { Profil } from "@/server/projet/profil";

import {
  espacesVisibles,
  filtreDocumentsVisibles,
  peutDeposer,
  peutModifierDossiers,
  peutSupprimerDossier,
  peutVoirEspace,
} from "../droits";
import { vueEspace, type Espace } from "./vues";

export interface ResumeEspace extends Espace {
  documents: number;
  droits: { deposer: boolean; modifierDossiers: boolean };
}

/** Espace commun, puis les espaces de commission que le compte parcourt. */
export async function espacesDocuments(profil: Profil): Promise<{ espaces: ResumeEspace[] }> {
  const comptes = await db.document.groupBy({
    by: ["commission"],
    where: filtreDocumentsVisibles(profil),
    _count: { _all: true },
  });
  const nombre = new Map(comptes.map((c) => [c.commission, c._count._all]));
  return {
    espaces: [null, ...espacesVisibles(profil)].map((commission) => ({
      ...vueEspace(commission),
      documents: nombre.get(commission) ?? 0,
      droits: {
        deposer: peutDeposer(profil, { commission }),
        modifierDossiers: peutModifierDossiers(profil, { commission }),
      },
    })),
  };
}

export interface ResumeDossier {
  id: string;
  nom: string;
  parentId: string | null;
  /** Documents visibles rangés directement dans ce dossier. */
  documents: number;
  droits: { modifier: boolean; supprimer: boolean };
}

/** Liste à plat des dossiers d'un espace, par nom : l'arbre se construit par `parentId`. */
export async function arborescenceDossiers(
  { espace: commission }: { espace: string | null },
  profil: Profil,
): Promise<{ espace: Espace; documentsRacine: number; dossiers: ResumeDossier[] }> {
  exiger(peutVoirEspace(profil, { commission }));
  const dossiers = await db.dossierDocument.findMany({ where: { commission } });
  const comptes = await db.document.groupBy({
    by: ["dossierId"],
    where: { AND: [filtreDocumentsVisibles(profil), { commission }] },
    _count: { _all: true },
  });
  const nombre = new Map(comptes.map((c) => [c.dossierId, c._count._all]));
  const parents = new Set(dossiers.map((d) => d.parentId));
  dossiers.sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  return {
    espace: vueEspace(commission),
    documentsRacine: nombre.get(null) ?? 0,
    dossiers: dossiers.map((dossier) => ({
      id: dossier.id,
      nom: dossier.nom,
      parentId: dossier.parentId,
      documents: nombre.get(dossier.id) ?? 0,
      droits: {
        modifier: peutModifierDossiers(profil, dossier),
        // Indicatif : un document invisible du compte fait aussi refuser la suppression.
        supprimer:
          peutSupprimerDossier(profil, dossier) &&
          !parents.has(dossier.id) &&
          !nombre.get(dossier.id),
      },
    })),
  };
}
