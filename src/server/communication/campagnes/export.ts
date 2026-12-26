// Résultats d'une campagne en CSV. Contient des coordonnées : droit à vérifier par l'appelant.
import { composerCsv, dateCsv, telephoneCsv, type Cellule } from "@/server/admin/csv";
import type { Export } from "@/server/admin/export";
import { db } from "@/server/db";

import {
  LIBELLE_NUMERO_INJOIGNABLE,
  LIBELLES_MOTIF_ECART,
  LIBELLES_STATUT_DESTINATAIRE,
  LIBELLES_STATUT_LIVRAISON,
  NUMERO_INJOIGNABLE,
} from "../constantes";

const ENTETES = [
  "Destinataire",
  "E-mail",
  "Téléphone",
  "Statut",
  "Motif d'écart",
  "Tentatives",
  "Erreur",
  "Envoyé le",
  "Livraison",
  "Date de livraison",
];

export async function exporterResultats(campagneId: string): Promise<Export> {
  const lignes = await db.destinataireCampagne.findMany({
    where: { campagneId },
    orderBy: [{ nomAffiche: "asc" }, { id: "asc" }],
  });
  const cellules = lignes.map((l): Cellule[] => [
    l.nomAffiche,
    l.email,
    l.telephone && telephoneCsv(l.telephone),
    LIBELLES_STATUT_DESTINATAIRE[l.statut],
    l.motifEcart && LIBELLES_MOTIF_ECART[l.motifEcart],
    l.tentatives,
    l.erreur === NUMERO_INJOIGNABLE ? LIBELLE_NUMERO_INJOIGNABLE : l.erreur,
    dateCsv(l.envoyeLe),
    l.statutLivraison && LIBELLES_STATUT_LIVRAISON[l.statutLivraison],
    dateCsv(l.livraisonLe),
  ]);
  return { contenu: composerCsv(ENTETES, cellules), lignes: cellules.length };
}
