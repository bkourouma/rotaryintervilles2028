"use server";

import { conclure } from "@/components/admin/conclure";
import type { EtatFormulaire } from "@/components/admin/etatFormulaire";
import { refusCsv } from "@/components/admin/finances/budget/importation";
import { FAITS_FINANCES } from "@/components/admin/finances/faits";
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
  return conclure(
    resultat,
    formulaire,
    ({ creees, ignorees }) =>
      FAITS_FINANCES["import-termine"](creees, ignorees),
    { destination: "/admin/finances" },
  );
}
