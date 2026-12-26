// Regroupement par format et ordre d'affichage, communs au site public et à l'écran des
// habilités. Module pur.
import { formatsPartenariat } from "@/content/partenariat";
import type { FormatInteret } from "@/server/validation/constantes";

export interface FormatSponsor {
  code: FormatInteret;
  /** Libellé de `src/content/partenariat.ts`, jamais le libellé saisi pour « Autre ». */
  libelle: string;
}

export interface GroupeSponsors<T> {
  /** `null` : aucun engagement enregistré. Toujours en dernier. */
  format: FormatSponsor | null;
  sponsors: T[];
}

interface Rangement {
  nom: string;
  format: FormatInteret | null;
  /** `Entreprise.ordreAffichage` : 1, 2, 3… ; 0 = jamais classée, donc à la suite. */
  ordre: number;
}

/** Nom affiché au public. */
export function nomAffiche({ nomPublic, raisonSociale }: {
  nomPublic: string | null;
  raisonSociale: string;
}): string {
  return nomPublic?.trim() || raisonSociale;
}

const rang = (ordre: number) => (ordre === 0 ? Number.MAX_SAFE_INTEGER : ordre);

function comparer(a: Rangement, b: Rangement): number {
  return rang(a.ordre) - rang(b.ordre) || a.nom.localeCompare(b.nom, "fr", { numeric: true });
}

/** Groupes non vides, dans l'ordre de `partenariat.ts`. */
export function regrouper<L extends Rangement, T>(
  lignes: L[],
  versSponsor: (ligne: L, format: FormatSponsor | null) => T,
): GroupeSponsors<T>[] {
  const triees = [...lignes].sort(comparer);
  const formats: (FormatSponsor | null)[] = [
    ...formatsPartenariat.map(({ code, libelle }) => ({ code, libelle })),
    null,
  ];
  return formats.flatMap((format) => {
    const sponsors = triees
      .filter((ligne) => ligne.format === (format?.code ?? null))
      .map((ligne) => versSponsor(ligne, format));
    return sponsors.length > 0 ? [{ format, sponsors }] : [];
  });
}
