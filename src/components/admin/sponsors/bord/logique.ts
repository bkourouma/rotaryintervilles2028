// Logique d’affichage du tableau de bord, de « À faire » et des réglages. Module pur :
// aucun montant n’est additionné ni recalculé ici.
import { etatAffichage, type CleAffichage } from "@/components/admin/sponsors/fiche/logique";
import { accorder } from "@/components/admin/format";
import type { ActiviteRecente, GenreActivite } from "@/server/sponsors/tableau";

export const LIBELLES_ACTIVITE: Record<GenreActivite, string> = {
  ECHANGE: "Échange noté",
  ETAPE: "Étape enregistrée",
  VERSEMENT_VALIDE: "Versement validé",
};

export const ACTIVITES_AFFICHEES = 5;

export interface ActiviteFusionnee extends Omit<ActiviteRecente, "genre"> {
  genres: { genre: GenreActivite; nombre: number }[];
}

/**
 * Une ligne par auteur et par entreprise, à la date la plus récente. La liste reçue va du
 * plus récent au plus ancien. L’auteur n’a que son nom : deux homonymes seraient réunis.
 */
export function fusionnerActivites(
  activites: readonly ActiviteRecente[],
  limite = ACTIVITES_AFFICHEES,
): ActiviteFusionnee[] {
  const lignes = new Map<string, ActiviteFusionnee>();
  for (const { genre, ...activite } of activites) {
    const cle = JSON.stringify([activite.auteur, activite.entreprise.id]);
    const ligne = lignes.get(cle) ?? { ...activite, genres: [] };
    lignes.set(cle, ligne);
    const deja = ligne.genres.find((g) => g.genre === genre);
    if (deja) deja.nombre += 1;
    else ligne.genres.push({ genre, nombre: 1 });
  }
  return [...lignes.values()].slice(0, limite);
}

/** « Versement validé, échange noté (2 fois) » */
export function libelleGenres(genres: ActiviteFusionnee["genres"]): string {
  return genres
    .map(({ genre, nombre }, rang) => {
      const libelle = LIBELLES_ACTIVITE[genre];
      const texte = rang === 0 ? libelle : libelle.toLowerCase();
      return nombre > 1 ? `${texte} (${accorder(nombre, "fois", "fois")})` : texte;
    })
    .join(", ");
}

export function libellePourcentage(pourcentage: number | null): string {
  return pourcentage === null
    ? "Aucun objectif n’est fixé."
    : `${pourcentage}\u00A0% de l’objectif atteint`;
}

interface Echeance {
  echeance: string;
  compteId: string | null;
  entreprise: string;
}

/** Celles du compte d’un côté, les autres de l’autre ; la plus ancienne d’abord. */
function separer<T>(lignes: readonly T[], compteId: string, lire: (ligne: T) => Echeance) {
  const triees = [...lignes].sort((a, b) => {
    const [x, y] = [lire(a), lire(b)];
    return (
      x.echeance.localeCompare(y.echeance) || x.entreprise.localeCompare(y.entreprise, "fr")
    );
  });
  return {
    miennes: triees.filter((ligne) => lire(ligne).compteId === compteId),
    autres: triees.filter((ligne) => lire(ligne).compteId !== compteId),
  };
}

export function separerRelances<
  T extends {
    porteur: { id: string } | null;
    relanceLe: string;
    entreprise: { raisonSociale: string };
  },
>(relances: readonly T[], compteId: string) {
  return separer(relances, compteId, (r) => ({
    echeance: r.relanceLe,
    compteId: r.porteur?.id ?? null,
    entreprise: r.entreprise.raisonSociale,
  }));
}

export function separerContreparties<
  T extends {
    responsable: { id: string } | null;
    echeance: string;
    entreprise: { raisonSociale: string };
  },
>(contreparties: readonly T[], compteId: string) {
  return separer(contreparties, compteId, (c) => ({
    echeance: c.echeance,
    compteId: c.responsable?.id ?? null,
    entreprise: c.entreprise.raisonSociale,
  }));
}

/** État d’un sponsor confirmé sur le site, avec la même règle que sa fiche. */
export function etatSponsorConfirme(sponsor: {
  logo: object | null;
  masquee: boolean;
}): CleAffichage {
  return etatAffichage({
    etape: "CONFIRME",
    aUnLogo: sponsor.logo !== null,
    masqueeDuSite: sponsor.masquee,
  }).cle;
}

export const SENS = ["monter", "descendre"] as const;
export type Sens = (typeof SENS)[number];

/** Nouvel ordre après un pas ; `null` si l’élément ne peut pas bouger dans ce sens. */
export function deplacer(ids: readonly string[], id: string, sens: Sens): string[] | null {
  const rang = ids.indexOf(id);
  const cible = sens === "monter" ? rang - 1 : rang + 1;
  if (rang < 0 || cible < 0 || cible >= ids.length) return null;
  const ordre = [...ids];
  [ordre[rang], ordre[cible]] = [ordre[cible], ordre[rang]];
  return ordre;
}

/** Ce que l’écran montrait d’un format : à comparer avant d’écrire un nouvel ordre. */
export const empreinteOrdre = (ids: readonly string[]) => ids.join(",");

/**
 * Ordre complet du format de `id`, après un pas. `null` : la liste a changé depuis
 * l’affichage, ou le pas est impossible.
 */
export function preparerOrdre(
  groupes: readonly { sponsors: readonly { entrepriseId: string }[] }[],
  id: string,
  sens: Sens,
  vu: string,
): string[] | null {
  const ids = groupes
    .map(({ sponsors }) => sponsors.map(({ entrepriseId }) => entrepriseId))
    .find((groupe) => groupe.includes(id));
  if (!ids || empreinteOrdre(ids) !== vu) return null;
  return deplacer(ids, id, sens);
}
