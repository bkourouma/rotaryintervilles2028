// Arbre des dossiers d’un espace, à partir de la liste à plat du moteur. Module pur.
import { identifiantSchema } from "@/server/projet/validation/commun";

import { CHEMIN_BIBLIOTHEQUE, ESPACES } from "./filtres";

export interface Noeud {
  id: string;
  nom: string;
  parentId: string | null;
}

export function lienEmplacement(
  espace: string,
  dossierId?: string | null,
): string {
  const base = `${CHEMIN_BIBLIOTHEQUE}/espaces/${espace}`;
  return dossierId ? `${base}/${dossierId}` : base;
}

export function lienDeposer(espace: string, dossierId?: string): string {
  const suite = new URLSearchParams({
    espace,
    ...(dossierId && { dossier: dossierId }),
  });
  return `${CHEMIN_BIBLIOTHEQUE}/deposer?${suite}`;
}

export function enfantsDe<T extends Noeud>(
  dossiers: readonly T[],
  parentId: string | null,
): T[] {
  return dossiers.filter((dossier) => dossier.parentId === parentId);
}

/** Du premier dossier sous la racine jusqu’à `id` ; vide si `id` est inconnu. */
export function cheminDe<T extends Noeud>(
  dossiers: readonly T[],
  id: string,
): T[] {
  const chemin: T[] = [];
  let courant = dossiers.find((dossier) => dossier.id === id);
  while (courant && !chemin.includes(courant)) {
    chemin.unshift(courant);
    const { parentId } = courant;
    courant = dossiers.find((dossier) => dossier.id === parentId);
  }
  return chemin;
}

/** Arbre mis à plat, parents avant enfants, `niveau` à partir de 1. */
export function aPlat<T extends Noeud>(
  dossiers: readonly T[],
  parentId: string | null = null,
  niveau = 1,
): (T & { niveau: number })[] {
  return enfantsDe(dossiers, parentId).flatMap((dossier) => [
    { ...dossier, niveau },
    ...aPlat(dossiers, dossier.id, niveau + 1),
  ]);
}

/** Ce qui suit un dossier qu’on déplace : ses sous-dossiers et les documents visibles. */
export function contenuDeBranche(
  dossiers: readonly (Noeud & { documents: number })[],
  id: string,
) {
  const descendants = aPlat(dossiers, id);
  return {
    sousDossiers: descendants.length,
    documents: descendants.reduce(
      (total, dossier) => total + dossier.documents,
      dossiers.find((dossier) => dossier.id === id)?.documents ?? 0,
    ),
  };
}

export interface Miette {
  libelle: string;
  /** Absent : la page en cours. */
  href?: string;
}

export function filAriane(
  espace: { id: string; nom: string },
  chemin: readonly Noeud[],
): Miette[] {
  const miettes: Miette[] = [
    { libelle: "Documents", href: CHEMIN_BIBLIOTHEQUE },
    { libelle: espace.nom, href: lienEmplacement(espace.id) },
    ...chemin.map(({ id, nom }) => ({
      libelle: nom,
      href: lienEmplacement(espace.id, id),
    })),
  ];
  const derniere = miettes[miettes.length - 1]!;
  miettes[miettes.length - 1] = { libelle: derniere.libelle };
  return miettes;
}

/** Destinations d’un dossier : ni lui, ni sa descendance, ni son emplacement actuel. */
export function destinations(
  espaces: readonly { id: string; nom: string; dossiers: readonly Noeud[] }[],
  actuel: { espace: string; dossier: Noeud },
) {
  return espaces.flatMap(({ id, nom, dossiers }) => {
    const ici = id === actuel.espace;
    const exclus = new Set(
      ici
        ? [
            actuel.dossier.id,
            ...aPlat(dossiers, actuel.dossier.id).map((d) => d.id),
          ]
        : [],
    );
    const options = [
      { parentId: null as string | null, libelle: `${nom} (à la racine)` },
      ...aPlat(dossiers)
        .filter((dossier) => !exclus.has(dossier.id))
        .map((dossier) => ({
          parentId: dossier.id as string | null,
          libelle: `${nom} ${"› ".repeat(dossier.niveau)}${dossier.nom}`,
        })),
    ];
    return options
      .filter(({ parentId }) => !ici || parentId !== actuel.dossier.parentId)
      .map(({ parentId, libelle }) => ({
        valeur: `${id}|${parentId ?? ""}`,
        libelle,
      }));
  });
}

/** Valeur de la liste « Destination » : « espace|dossier parent ». */
export function lireDestination(
  valeur: unknown,
): { espace: string; parentId?: string } | null {
  if (typeof valeur !== "string") return null;
  const [espace, parent, ...reste] = valeur.split("|");
  if (parent === undefined || reste.length > 0 || !ESPACES.includes(espace!))
    return null;
  if (parent === "") return { espace: espace! };
  const lu = identifiantSchema.safeParse(parent);
  return lu.success ? { espace: espace!, parentId: lu.data } : null;
}

/** Accueil : en tuiles, l’espace commun et les espaces qui ont des documents ; le reste replié. */
export function repartirEspaces<
  T extends { commission: string | null; documents: number },
>(espaces: readonly T[]): { enTuiles: T[]; sansDocument: T[] } {
  const montre = (e: T) => e.commission === null || e.documents > 0;
  return {
    enTuiles: espaces.filter(montre),
    sansDocument: espaces.filter((e) => !montre(e)),
  };
}
