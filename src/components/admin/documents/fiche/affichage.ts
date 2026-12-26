// Logique d’affichage du dépôt, de la fiche et de la corbeille. Module pur (testé).
import { formaterJour, ajouterJours, aujourdhui } from "@/server/projet/dates";
import type { Profil } from "@/server/projet/droits";
import { COMMISSIONS, nomCommission } from "@/server/projet/referentiel";
import {
  ESPACE_COMMUN,
  JOURS_AVANT_PURGE,
  LIBELLE_ESPACE_COMMUN,
  LIBELLES_STATUT_DOCUMENT,
  LIBELLES_VISIBILITE_DOCUMENT,
  STATUTS_DOCUMENT,
  type StatutDocument,
  visibiliteParDefaut,
  VISIBILITES_DOCUMENT,
  type VisibiliteDocument,
  visibilitesPossibles,
} from "@/server/documents/constantes";
import { peutDeposerAvecVisibilite } from "@/server/documents/droits";

export const CHEMIN_DOCUMENTS = "/admin/documents";
export const CHEMIN_DEPOT = `${CHEMIN_DOCUMENTS}/deposer`;
export const CHEMIN_CORBEILLE = `${CHEMIN_DOCUMENTS}/corbeille`;

export const lienFiche = (id: string) =>
  `${CHEMIN_DOCUMENTS}/fiche/${encodeURIComponent(id)}`;

const CHEMINS_CIBLE = {
  activite: "/admin/projet/activites",
  compteRendu: "/admin/projet/reunions",
  depense: "/admin/finances/depenses",
} as const;

/** Fiche de l’élément lié. Le serveur ne rend que les liens dont le compte voit la cible. */
export const lienCible = (type: keyof typeof CHEMINS_CIBLE, id: string) =>
  `${CHEMINS_CIBLE[type]}/${encodeURIComponent(id)}`;

/** `commission` en base (`null` : espace commun) vers la valeur d’adresse et de formulaire. */
export const valeurEspace = (commission: string | null) =>
  commission ?? ESPACE_COMMUN;

export const lienEspace = (
  commission: string | null,
  dossierId?: string | null,
) =>
  `${CHEMIN_DOCUMENTS}/espaces/${valeurEspace(commission)}${
    dossierId ? `/${encodeURIComponent(dossierId)}` : ""
  }`;

export const nomEspace = (commission: string | null) =>
  commission === null ? LIBELLE_ESPACE_COMMUN : nomCommission(commission);

export interface Option {
  valeur: string;
  libelle: string;
}

export interface DossierPlat {
  id: string;
  nom: string;
  parentId: string | null;
}

/** « Parent / Enfant », par chemin : une liste à plat qui se lit comme l’arbre. */
export function optionsDossiers(dossiers: readonly DossierPlat[]): Option[] {
  const parId = new Map(dossiers.map((d) => [d.id, d]));
  const chemin = (dossier: DossierPlat) => {
    const noms = [dossier.nom];
    const vus = new Set([dossier.id]);
    let parent = dossier.parentId ? parId.get(dossier.parentId) : undefined;
    while (parent && !vus.has(parent.id)) {
      vus.add(parent.id);
      noms.unshift(parent.nom);
      parent = parent.parentId ? parId.get(parent.parentId) : undefined;
    }
    return noms.join(" / ");
  };
  return dossiers
    .map((d) => ({ valeur: d.id, libelle: chemin(d) }))
    .sort((a, b) => a.libelle.localeCompare(b.libelle, "fr"));
}

const AIDES_VISIBILITE: Record<VisibiliteDocument, string> = {
  COMITE: "tous les comptes du comité",
  COMMISSION: "les membres de la commission et les administrateurs",
  RESTREINT:
    "les personnes désignées, le responsable de la commission et les administrateurs",
};

/** Ce que veut dire une visibilité, dans cet espace. */
export function descriptionVisibilite(
  visibilite: VisibiliteDocument,
  commission: string | null,
): string {
  if (visibilite === "RESTREINT" && commission === null) {
    return "les personnes désignées et les administrateurs";
  }
  return AIDES_VISIBILITE[visibilite];
}

/** Les visibilités que ce compte peut choisir en déposant dans cet espace. */
export function optionsVisibilite(
  profil: Profil,
  commission: string | null,
): (Option & { parDefaut: boolean })[] {
  return VISIBILITES_DOCUMENT.filter((v) =>
    peutDeposerAvecVisibilite(profil, { commission }, v),
  ).map((v) => ({
    valeur: v,
    libelle: LIBELLES_VISIBILITE_DOCUMENT[v],
    parDefaut: v === visibiliteParDefaut(commission),
  }));
}

/** Une destination de déplacement : « espace|dossier » (dossier vide : la racine). */
export const valeurDestination = (
  commission: string | null,
  dossierId?: string | null,
) => `${valeurEspace(commission)}|${dossierId ?? ""}`;

export function lireDestination(valeur: string): {
  espace: string;
  dossierId: string;
} {
  const [espace = "", dossierId = ""] = valeur.split("|");
  return { espace, dossierId };
}

export const commissionsConnues: readonly string[] = COMMISSIONS.map(
  ({ id }) => id,
);

// --- Confirmations ---

export function texteCorbeille(jours: number): string {
  return (
    "Le document disparaît des listes et ne peut plus être téléchargé. " +
    `Il reste restaurable pendant ${jours} jours depuis la corbeille.`
  );
}

export function texteRestauration(): string {
  return "Le document revient à sa place, avec ses versions et sa visibilité.";
}

export function textePurge(titre: string): string {
  return (
    `Suppression définitive de « ${titre} », avec toutes ses versions et ses fichiers. ` +
    "C’est irréversible\u00A0: rien ne pourra être récupéré."
  );
}

export const TEXTE_VISIBILITE =
  "Une visibilité plus large donne accès au document, et à toutes ses anciennes versions, " +
  "à davantage de personnes.";

export const TEXTE_DEPLACEMENT =
  "Changer d’espace change qui voit le document\u00A0: « Membres de la commission » désigne " +
  "alors la nouvelle commission.";

export const TEXTES_STATUT: Record<StatutDocument, string> = {
  BROUILLON:
    "Brouillon\u00A0: le document redevient modifiable par son auteur.",
  VALIDE:
    "Validé\u00A0: seuls les administrateurs et le responsable peuvent le modifier.",
  ARCHIVE: "Archivé\u00A0: le document ne peut plus être modifié.",
};

export const optionsStatut = (
  statuts: readonly StatutDocument[],
  courant: StatutDocument,
) =>
  statuts
    .filter((s) => s !== courant)
    .map((s) => ({ valeur: s, libelle: LIBELLES_STATUT_DOCUMENT[s] }));

// --- Corbeille ---

export interface EtatDelais {
  /** Restauration : ce qu’il faut dire sur le délai. */
  restauration: string;
  /** Suppression définitive : `null` si le compte n’a pas à en entendre parler. */
  purge: string | null;
}

export function delaisCorbeille(
  {
    supprimeLe,
    restaurableJusquau,
    purger,
  }: { supprimeLe: Date; restaurableJusquau: string; purger: boolean },
  administrateur: boolean,
  jour: string = aujourdhui(),
): EtatDelais {
  const restauration =
    jour <= restaurableJusquau
      ? `Restaurable jusqu’au ${formaterJour(restaurableJusquau)}.`
      : "Le délai de restauration est dépassé.";
  if (!administrateur) return { restauration, purge: null };
  const fin = ajouterJours(aujourdhui(supprimeLe), JOURS_AVANT_PURGE);
  return {
    restauration,
    purge: purger
      ? null
      : `Suppression définitive possible après le ${formaterJour(fin)}.`,
  };
}

// --- Journal ---

const ENUMS: Record<string, string> = {
  ...LIBELLES_VISIBILITE_DOCUMENT,
  ...LIBELLES_STATUT_DOCUMENT,
};
const MOTIF_ENUMS = new RegExp(
  `\\b(${[...VISIBILITES_DOCUMENT, ...STATUTS_DOCUMENT].join("|")})\\b`,
  "g",
);

/**
 * Détails du journal, écrits par le moteur avec des identifiants : remplacés par des noms
 * connus, sinon par un terme général. Un identifiant ne s’affiche jamais.
 */
export function traduireDetails(
  details: string | null,
  noms: {
    comptes: ReadonlyMap<string, string>;
    dossiers: ReadonlyMap<string, string>;
  },
): string | null {
  if (!details) return null;
  return details
    .replace(
      /^Lien (ajouté|retiré) : (activité|compte rendu|dépense) \S+$/u,
      (_, fait, type) => {
        return `Lien ${fait}\u00A0: ${type}`;
      },
    )
    .replace(/(ajoutés|retirés) : ([^;]+)/g, (_, fait, liste: string) => {
      const personnes = liste
        .trim()
        .split(", ")
        .map((id) => noms.comptes.get(id) ?? "un compte");
      return `${fait}\u00A0: ${personnes.join(", ")} `;
    })
    .replace(/dossier (?!racine)(\S+)/g, (_, id) => {
      const nom = noms.dossiers.get(id);
      return nom ? `dossier « ${nom} »` : "un dossier";
    })
    .replace(/Espace (\S+) → (\S+)/, (_, avant, apres) => {
      const espace = (id: string) =>
        nomEspace(id === ESPACE_COMMUN ? null : id);
      return `${espace(avant)} → ${espace(apres)}`;
    })
    .replace(MOTIF_ENUMS, (valeur) => ENUMS[valeur])
    .replace(/^Champs : /, "Champs\u00A0: ")
    .replace(/ ;/g, "\u00A0;")
    .trim();
}

/** Visibilités proposées à un document déplacé ou dont on change la visibilité. */
export const optionsDeVisibilite = (commission: string | null): Option[] =>
  visibilitesPossibles(commission).map((v) => ({
    valeur: v,
    libelle: LIBELLES_VISIBILITE_DOCUMENT[v],
  }));
