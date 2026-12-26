// Ce que les fiches montrent des justificatifs et des preuves. Séparé du service, qui dépend
// des versements et des contreparties.
import type { Prisma } from "@/generated/prisma/client";

import {
  peutRetirerPieceSponsor,
  peutVoirPieceSponsor,
  type ParentPieceSponsorDroits,
  type ProfilSponsoring,
} from "../droits";
import type { ParentPieceSponsor } from "../validation/pieces";

export interface PieceSponsorLue {
  /** Adresse du fichier : `/api/sponsors/pieces/<id>`. */
  id: string;
  nomOrigine: string;
  typeMime: string;
  tailleOctets: number;
  deposeePar: string;
  deposeeLe: string;
  retirable: boolean;
}

/** Sélection d'une fiche, pièces retirées COMPRISES : `piecesLues` les écarte. */
export const CHAMPS_PIECE_LUE = {
  orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  // Jamais `nomStockage`.
  select: {
    id: true,
    nomOrigine: true,
    typeMime: true,
    tailleOctets: true,
    createdAt: true,
    retireeLe: true,
    auteur: { select: { nom: true } },
  },
} satisfies Prisma.VersementSponsor$justificatifsArgs;

type Ligne = Prisma.PieceSponsorGetPayload<{ select: (typeof CHAMPS_PIECE_LUE)["select"] }>;

/** Du plus ancien au plus récent, sans les pièces retirées. */
export function piecesLues(
  profil: ProfilSponsoring,
  lignes: readonly Ligne[],
  parent: ParentPieceSponsorDroits,
): PieceSponsorLue[] {
  return lignes
    .filter((piece) => peutVoirPieceSponsor(profil, piece))
    .map(({ id, nomOrigine, typeMime, tailleOctets, createdAt, retireeLe, auteur }) => ({
      id,
      nomOrigine,
      typeMime,
      tailleOctets,
      deposeePar: auteur.nom,
      deposeeLe: createdAt.toISOString(),
      retirable: peutRetirerPieceSponsor(profil, { ...parent, retireeLe }),
    }));
}

/** Pièces d'un parent ; `retirees` compte aussi celles qui ont été retirées. */
export function compterPieces(
  tx: Pick<Prisma.TransactionClient, "pieceSponsor">,
  { type, id }: ParentPieceSponsor,
  { retirees = false } = {},
): Promise<number> {
  return tx.pieceSponsor.count({
    where: {
      ...(type === "versement" ? { versementId: id } : { contrepartieId: id }),
      ...(retirees ? {} : { retireeLe: null }),
    },
  });
}
