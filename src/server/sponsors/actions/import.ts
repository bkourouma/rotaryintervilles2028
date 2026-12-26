"use server";

// Chaque fonction exportée ici est un point d'entrée PUBLIC.
import { ecritureSponsoring, type Resultat } from "../action";
import { importer, type BilanImportEntreprises } from "../entreprises/import";
import { importEntreprisesSchema } from "../validation/entreprises";

export async function importerEntreprises(
  entree: unknown,
): Promise<Resultat<BilanImportEntreprises>> {
  const resultat = await ecritureSponsoring(
    importEntreprisesSchema,
    entree,
    async ({ contenu }, profil) => ({ rapport: await importer(contenu, profil) }),
  );
  if (!resultat.ok) return resultat;
  const { rapport } = resultat;
  return "erreurs" in rapport
    ? { ok: false, erreurs: rapport.erreurs }
    : { ok: true, ...rapport.bilan };
}
