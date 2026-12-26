// Filtres de la bibliothèque, lus dans l’adresse, et traitements faits côté écran.
// Module pur : ni texte cherché ni nom dans l’adresse.
import {
  identifiantSchema,
  dateSchema,
} from "@/server/projet/validation/commun";
import { IDS_COMMISSION } from "@/server/projet/referentiel";
import {
  TYPES_FICHIER,
  type ExtensionFichier,
} from "@/server/projet/stockage/types";
import {
  ESPACE_COMMUN,
  VISIBILITES_DOCUMENT,
  type VisibiliteDocument,
} from "@/server/documents/constantes";
import {
  TRIS_DOCUMENT,
  type TriDocument,
} from "@/server/documents/validation/lectures";

import {
  construireLien,
  lireChoix,
  lirePage,
  lireTexte,
  type ParametresUrl,
} from "../../url";

export const CHEMIN_BIBLIOTHEQUE = "/admin/documents";
export const PAR_PAGE = 20;

export const ESPACES: readonly string[] = [ESPACE_COMMUN, ...IDS_COMMISSION];
const EXTENSIONS = Object.keys(TYPES_FICHIER) as ExtensionFichier[];

/** Une ligne par libellé : « jpeg » double « jpg », même type enregistré. */
export const OPTIONS_TYPE = EXTENSIONS.filter(
  (extension) => extension !== "jpeg",
).map((extension) => ({
  valeur: extension,
  libelle: TYPES_FICHIER[extension].libelle,
}));

export interface Filtres {
  espace?: string;
  type?: ExtensionFichier;
  auteur?: string;
  du?: string;
  au?: string;
  visibilite?: VisibiliteDocument;
  tri: TriDocument;
  page: number;
}

function lireJour(parametres: ParametresUrl, cle: string): string | undefined {
  const lu = dateSchema.safeParse(lireTexte(parametres, cle));
  return lu.success ? lu.data : undefined;
}

export function lireFiltres(parametres: ParametresUrl): Filtres {
  const auteur = identifiantSchema.safeParse(lireTexte(parametres, "auteur"));
  return {
    espace: lireChoix(parametres, "espace", ESPACES),
    type: lireChoix(parametres, "type", EXTENSIONS),
    auteur: auteur.success ? auteur.data : undefined,
    du: lireJour(parametres, "du"),
    au: lireJour(parametres, "au"),
    visibilite: lireChoix(parametres, "visibilite", VISIBILITES_DOCUMENT),
    tri: lireChoix(parametres, "tri", TRIS_DOCUMENT) ?? "MODIFICATION",
    page: lirePage(parametres),
  };
}

/** Filtres à reporter d’une adresse à l’autre : sans la page ni le tri par défaut. */
export function filtresConserves(filtres: Filtres): Record<string, string> {
  const { espace, type, auteur, du, au, visibilite } = filtres;
  const tri = filtres.tri === "MODIFICATION" ? undefined : filtres.tri;
  return Object.fromEntries(
    Object.entries({ espace, type, auteur, du, au, visibilite, tri }).filter(
      (paire): paire is [string, string] => Boolean(paire[1]),
    ),
  );
}

export function lienBibliotheque(
  conserves: Record<string, string> = {},
  page = 1,
): string {
  return construireLien(CHEMIN_BIBLIOTHEQUE, { ...conserves, page });
}

/** Critères de `rechercherDocuments` ; la visibilité, inconnue du moteur, se filtre ensuite. */
export function criteresMoteur(filtres: Filtres, texte: string) {
  const { espace, type, auteur, du, au, tri } = filtres;
  return {
    texte: texte || undefined,
    espace,
    type,
    auteurId: auteur,
    du,
    au,
    tri,
  };
}

/** Toutes les pages d’une lecture paginée. */
export async function toutLire<T>(
  lire: (page: number) => Promise<{ elements: T[]; pages: number }>,
): Promise<T[]> {
  const premiere = await lire(1);
  const elements = [...premiere.elements];
  for (let page = 2; page <= premiere.pages; page += 1) {
    elements.push(...(await lire(page)).elements);
  }
  return elements;
}

export function filtrerVisibilite<T extends { visibilite: VisibiliteDocument }>(
  documents: readonly T[],
  visibilite: VisibiliteDocument | undefined,
): T[] {
  return documents.filter((d) => !visibilite || d.visibilite === visibilite);
}

/** Page d’une liste déjà lue ; une page trop grande mène à la dernière. */
export function paginerEnMemoire<T>(
  elements: readonly T[],
  page: number,
  parPage = PAR_PAGE,
) {
  const pages = Math.ceil(elements.length / parPage);
  const rang = Math.min(page, Math.max(pages, 1));
  return {
    elements: elements.slice((rang - 1) * parPage, rang * parPage),
    total: elements.length,
    page: rang,
    pages,
  };
}

/** Auteurs des documents visibles, par nom. */
export function auteursDe(
  documents: readonly { auteur: { id: string; nom: string } }[],
) {
  const noms = new Map(documents.map(({ auteur }) => [auteur.id, auteur.nom]));
  return [...noms]
    .map(([valeur, libelle]) => ({ valeur, libelle }))
    .sort((a, b) => a.libelle.localeCompare(b.libelle, "fr"));
}

/** Espaces proposés au filtre : ceux parcourus, et ceux des documents visibles. */
export function espacesProposes(
  parcourus: readonly { commission: string | null; nom: string }[],
  documents: readonly { espace: { commission: string | null; nom: string } }[],
) {
  const noms = new Map(
    [...parcourus, ...documents.map((d) => d.espace)].map(
      ({ commission, nom }) => [commission ?? ESPACE_COMMUN, nom],
    ),
  );
  return [...noms]
    .sort(([a], [b]) => ESPACES.indexOf(a) - ESPACES.indexOf(b))
    .map(([valeur, libelle]) => ({ valeur, libelle }));
}
