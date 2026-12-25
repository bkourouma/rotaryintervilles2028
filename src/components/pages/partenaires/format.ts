// Présélection du format de partenariat. Module pur.
import { formatsPartenariat, type CodeFormatPartenariat } from "@/content/partenariat";

/** Le code s’il est connu ; rien pour une valeur inconnue, répétée dans l’adresse ou absente. */
export function formatConnu(valeur: unknown): CodeFormatPartenariat | undefined {
  return formatsPartenariat.find(({ code }) => code === valeur)?.code;
}

/** Adresse d’un choix de format : elle seule suffit sans JavaScript. */
export const lienFormat = (code: CodeFormatPartenariat) =>
  `/partenaires?format=${code}#demande` as const;

/** Le format que désigne un lien, s’il s’agit d’un lien de choix. */
export function formatDuLien(href: string): CodeFormatPartenariat | undefined {
  const adresse = new URL(href, "http://site.invalid");
  if (adresse.pathname !== "/partenaires") return undefined;
  return formatConnu(adresse.searchParams.get("format"));
}

/** Coche la capsule du format ; les autres champs ne sont pas touchés. */
export function cocherFormat(
  capsules: Iterable<{ value: string; checked: boolean }>,
  code: CodeFormatPartenariat,
): void {
  for (const capsule of capsules) {
    if (capsule.value === code) capsule.checked = true;
  }
}
