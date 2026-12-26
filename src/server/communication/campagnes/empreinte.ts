// Empreinte d'un envoi : ce que l'auteur a vu à l'aperçu, comparé à ce qui partirait.
import { createHash } from "node:crypto";

import type { ContenuCampagne } from "./rendu";

/**
 * SHA-256 du canal, de la catégorie, du texte et de TOUTES les clés des destinataires
 * retenus. Les valeurs des variables (montant, nom…) n'y entrent pas.
 */
export function empreinteEnvoi(
  { canal, categorie, objet, corps }: ContenuCampagne,
  cles: string[],
): string {
  const lignes = (texte: string) => texte.replace(/\r\n?/g, "\n").trim();
  const contenu = [
    canal,
    categorie,
    canal === "EMAIL" ? lignes(objet ?? "") : "",
    lignes(corps),
    [...cles].sort(),
  ];
  return createHash("sha256").update(JSON.stringify(contenu)).digest("hex");
}
