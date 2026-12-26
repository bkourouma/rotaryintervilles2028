// Adresses et textes des pièces jointes d’un versement ou d’une contrepartie. Module pur.
import { formatTaille } from "@/components/admin/documents/partage/fichiers";
import { formatDateHeure } from "@/components/admin/format";
import { lienEntreprise } from "@/components/admin/sponsors/chemins";
import type { PieceSponsorLue } from "@/server/sponsors/pieces/lecture";

export type CiblePieces = { versementId: string } | { contrepartieId: string };

/** Les identifiants reçus du navigateur ne composent une adresse qu’une fois vérifiés. */
export const estIdentifiantPiece = (valeur: string) => /^[A-Za-z0-9_-]{1,64}$/.test(valeur);

export const estJustificatif = (cible: CiblePieces): cible is { versementId: string } =>
  "versementId" in cible;

/** `versementId=…` ou `contrepartieId=…`, attendu par la route du contrat. */
export function requeteCible(cible: CiblePieces): string {
  return new URLSearchParams(
    estJustificatif(cible)
      ? { versementId: cible.versementId }
      : { contrepartieId: cible.contrepartieId },
  ).toString();
}

/** Unique dans la page : une cible n’a qu’un bloc de pièces. */
export function ancrePieces(cible: CiblePieces): string {
  return estJustificatif(cible)
    ? `pieces-versement-${cible.versementId}`
    : `pieces-contrepartie-${cible.contrepartieId}`;
}

export const routeEnvoi = (cible: CiblePieces) => `/api/sponsors/pieces?${requeteCible(cible)}`;

export const relaisEnvoi = (entrepriseId: string, cible: CiblePieces) =>
  `${lienEntreprise(entrepriseId)}/pieces-envoi?${requeteCible(cible)}`;

export function detailPiece({
  tailleOctets,
  deposeePar,
  deposeeLe,
}: Pick<PieceSponsorLue, "tailleOctets" | "deposeePar" | "deposeeLe">): string {
  return `${formatTaille(tailleOctets)}. Déposée par ${deposeePar} le ${formatDateHeure(new Date(deposeeLe))}.`;
}
