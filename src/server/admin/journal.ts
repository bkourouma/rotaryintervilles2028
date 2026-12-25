import { nomsDesComptes } from "@/server/comptes";
import { db } from "@/server/db";

/**
 * Lignes d'audit visant l'un des identifiants d'un dossier ou d'un de ses
 * paiements. `acteurNom` est le nom du membre du comité, ou `null` si l'acteur
 * n'est pas un compte (payeur, prestataire).
 */
export async function journalDe(cibles: string[]) {
  const lignes = await db.journalAudit.findMany({
    where: { cible: { in: cibles } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const noms = await nomsDesComptes([...new Set(lignes.map(({ acteur }) => acteur))]);
  return lignes.map((ligne) => ({ ...ligne, acteurNom: noms[ligne.acteur] ?? null }));
}
