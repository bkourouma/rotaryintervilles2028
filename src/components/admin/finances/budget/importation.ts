// Import CSV du budget : modèle, contrôle du fichier et rapport d’erreurs. Module pur.
import type { Erreurs } from "@/server/types";

/**
 * Le moteur admet 200 000 caractères, soit au plus 600 000 octets en UTF-8 : sous la limite
 * de 1 Mo des actions serveur.
 */
export const TAILLE_MAX_IMPORT = 600_000;

/** L’en-tête seul : aucune ligne d’exemple qui pourrait être importée. BOM pour les tableurs. */
export function modeleImportCsv(): string {
  return "\uFEFFcommission;libellé;montant prévu\r\n";
}

/** Pourquoi ce fichier ne sera pas envoyé ; `null` s’il peut l’être. */
export function refusCsv(nom: string, taille: number): string | null {
  if (!/\.(csv|txt)$/i.test(nom)) {
    return "Choisissez un fichier CSV. Depuis un tableur, enregistrez au format « CSV UTF-8 ».";
  }
  if (taille > TAILLE_MAX_IMPORT) {
    return "Le fichier dépasse 600\u00A0Ko. Découpez-le, puis importez chaque partie.";
  }
  return null;
}

export interface RapportImport {
  generales: string[];
  lignes: { numero: number; messages: string[] }[];
}

/** Sépare les erreurs `ligne.N`, triées par numéro, des erreurs sur le fichier entier. */
export function trierErreursImport(erreurs: Erreurs): RapportImport {
  const rapport: RapportImport = { generales: [], lignes: [] };
  for (const [cle, messages] of Object.entries(erreurs)) {
    const numero = /^ligne\.(\d+)$/.exec(cle)?.[1];
    if (numero) rapport.lignes.push({ numero: Number(numero), messages });
    else rapport.generales.push(...messages);
  }
  rapport.lignes.sort((a, b) => a.numero - b.numero);
  return rapport;
}
