"use server";

import { conclureLot } from "@/components/admin/documents/partage/conclure";
import type { EtatFormulaire } from "@/components/admin/etatFormulaire";
import { refusCsv } from "@/components/admin/finances/budget/importation";
import { accorder } from "@/components/admin/format";
import { importerBudget } from "@/server/projet/actions/budget";

export async function importerFichier(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const fichier = formulaire.get("fichier");
  if (!(fichier instanceof File) || !fichier.name) {
    return { erreurs: { contenu: ["Choisissez un fichier CSV."] } };
  }
  const refus = refusCsv(fichier.name, fichier.size);
  if (refus) return { erreurs: { contenu: [refus] } };

  const resultat = await importerBudget({ contenu: await fichier.text() });
  return conclureLot(
    resultat,
    formulaire,
    ({ creees, ignorees }) => ({
      type: "succes",
      titre: "Import terminé",
      detail: `${accorder(creees, "ligne créée", "lignes créées")}\u00A0; ${accorder(ignorees, "ligne déjà enregistrée, inchangée", "lignes déjà enregistrées, inchangées")}.`,
    }),
    { destination: "/admin/finances" },
  );
}
