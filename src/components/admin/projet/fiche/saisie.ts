// Formulaires de la fiche : lecture du FormData et listes proposées. Module pur.

const INSECABLE = "\u00A0";

export const CHAMPS_ACTIVITE = [
  "titre",
  "commission",
  "description",
  "responsableId",
  "participantIds",
  "priorite",
  "dateDebut",
  "echeance",
  "jalonId",
  "etiquettes",
] as const;

/** « a, b , » donne `["a", "b"]`. */
export function decouperEtiquettes(saisie: string): string[] {
  return saisie
    .split(",")
    .map((libelle) => libelle.trim())
    .filter(Boolean);
}

/** Entrée du moteur à partir du formulaire ; un champ absent reste absent (inchangé). */
export function lireSaisieActivite(formulaire: FormData) {
  const lu = (nom: string) => formulaire.get(nom) ?? undefined;
  const etiquettes = formulaire.get("etiquettes");
  return {
    titre: lu("titre"),
    commission: lu("commission"),
    description: lu("description"),
    responsableId: lu("responsableId"),
    participantIds: formulaire.getAll("participantIds"),
    priorite: lu("priorite"),
    dateDebut: lu("dateDebut"),
    echeance: lu("echeance"),
    jalonId: lu("jalonId"),
    etiquettes: typeof etiquettes === "string" ? decouperEtiquettes(etiquettes) : undefined,
  };
}

/** Messages d’un champ, y compris ceux de ses éléments (`participantIds.1`). */
export function erreursDuChamp(
  erreurs: Record<string, string[]> | undefined,
  champ: string,
): string[] {
  const messages = Object.entries(erreurs ?? {}).flatMap(([cle, liste]) =>
    cle === champ || cle.startsWith(`${champ}.`) ? liste : [],
  );
  return [...new Set(messages)];
}

/** Messages qu’aucun champ ne porte : ils vont dans le bandeau. */
export function erreursGenerales(erreurs: Record<string, string[]> | undefined): string[] {
  const champs: readonly string[] = CHAMPS_ACTIVITE.filter((champ) => champ !== "commission");
  return Object.entries(erreurs ?? {}).flatMap(([cle, liste]) =>
    champs.includes(cle.split(".")[0]) ? [] : liste,
  );
}

interface Compte {
  id: string;
  nom: string;
}

/**
 * Personnes proposées. Sans changement de commission, celles déjà affectées restent proposées
 * même si elles n’en sont plus membres : enregistrer ne les retire pas à leur insu. Vers une
 * autre commission, elles sont écartées et nommées (`ecartes`).
 */
export function comptesProposes(
  affectables: readonly Compte[],
  affectes: readonly Compte[],
  memeCommission: boolean,
): { comptes: Compte[]; ecartes: string[] } {
  const connus = new Set(affectables.map(({ id }) => id));
  const hors = [...new Map(affectes.map((c) => [c.id, c])).values()].filter(
    ({ id }) => !connus.has(id),
  );
  if (!memeCommission) return { comptes: [...affectables], ecartes: hors.map(({ nom }) => nom) };
  return {
    comptes: [
      ...affectables,
      ...hors.map(({ id, nom }) => ({ id, nom: `${nom} (n’est plus membre)` })),
    ],
    ecartes: [],
  };
}

interface Jalon {
  id: string;
  titre: string;
  commission: string | null;
  statut: string;
  libelleEcheance: string;
}

/** Jalons transversaux ou de la commission ; un jalon annulé seulement s’il est déjà choisi. */
export function jalonsProposes(
  jalons: readonly Jalon[],
  commission: string,
  choisi?: string,
): { valeur: string; libelle: string }[] {
  return jalons
    .filter(
      (j) =>
        (j.commission === null || j.commission === commission) &&
        (j.statut !== "ANNULE" || j.id === choisi),
    )
    .map((j) => ({
      valeur: j.id,
      libelle: j.libelleEcheance
        ? `${j.titre}${INSECABLE}· ${j.libelleEcheance}`
        : j.titre,
    }));
}

/** Ordre après avoir échangé l’élément `rang` avec son voisin (`pas` : -1 monte, 1 descend). */
export function nouvelOrdre(ids: readonly string[], rang: number, pas: -1 | 1): string[] {
  const ordre = [...ids];
  const voisin = rang + pas;
  if (voisin < 0 || voisin >= ordre.length || rang < 0 || rang >= ordre.length) return ordre;
  [ordre[rang], ordre[voisin]] = [ordre[voisin], ordre[rang]];
  return ordre;
}
