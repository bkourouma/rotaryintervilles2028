// Adresses de l’espace du comité : lecture sûre des paramètres et construction des liens.
// Module pur, sans donnée personnelle : une adresse finit dans l’historique et les journaux.

export const ACCUEIL_COMITE = "/admin";
export const CONNEXION = "/admin/connexion";
export const CONNEXION_EXPIREE = `${CONNEXION}?motif=expiree`;

/** Forme de `await searchParams` dans une page. */
export type ParametresUrl = Record<string, string | string[] | undefined>;

/** Premier texte du paramètre, sans espaces de bordure, coupé à `max` ; vide si absent. */
export function lireTexte(parametres: ParametresUrl, cle: string, max = 100): string {
  const valeur = parametres[cle];
  const texte = Array.isArray(valeur) ? valeur[0] : valeur;
  return (texte ?? "").trim().slice(0, max).trim();
}

/** Valeur du paramètre si elle appartient à la liste fermée, sinon `undefined`. */
export function lireChoix<T extends string>(
  parametres: ParametresUrl,
  cle: string,
  valeurs: readonly T[],
): T | undefined {
  const texte = lireTexte(parametres, cle);
  return valeurs.find((valeur) => valeur === texte);
}

/** Numéro de page, 1 si le paramètre est absent ou fantaisiste. */
export function lirePage(parametres: ParametresUrl): number {
  const texte = lireTexte(parametres, "page");
  return /^[1-9]\d{0,4}$/.test(texte) ? Number(texte) : 1;
}

/** Chemin suivi des seuls paramètres utiles : ni valeur vide, ni `page=1`. */
export function construireLien(
  chemin: string,
  parametres: Record<string, string | number | null | undefined> = {},
): string {
  const recherche = new URLSearchParams();
  for (const [cle, valeur] of Object.entries(parametres)) {
    if (valeur === null || valeur === undefined || valeur === "") continue;
    if (cle === "page" && Number(valeur) === 1) continue;
    recherche.set(cle, String(valeur));
  }
  const suite = recherche.toString();
  return suite ? `${chemin}?${suite}` : chemin;
}

const REFERENCE = /^(DAL|CLB)-[A-Z0-9]{1,16}$/;

/** Référence d’inscription bien formée, sinon `undefined`. */
export function lireReference(valeur: unknown): string | undefined {
  return typeof valeur === "string" && REFERENCE.test(valeur) ? valeur : undefined;
}

/** Fiche d’une inscription : dossier (`DAL-…`) ou club (`CLB-…`). */
export function lienInscription(reference: string): string {
  const rubrique = reference.startsWith("CLB-") ? "clubs" : "dossiers";
  return `${ACCUEIL_COMITE}/${rubrique}/${encodeURIComponent(reference)}`;
}

const CHEMIN_COMITE = /^\/admin(?:\/[A-Za-z0-9-]+)*$/;
// Seules des valeurs de listes fermées reviennent dans l’adresse : jamais `recherche` ni
// `club`, qui peuvent contenir un nom ou une adresse e-mail. Un module dont les pages ont
// d’autres paramètres à valeurs fermées passe sa propre liste.
const PARAMETRES_CONSERVES = ["statut", "formule", "typeDossier", "type", "page"];

/**
 * Page de l’espace où revenir après une action. La valeur vient d’un champ de formulaire :
 * toute adresse qui sort de l’espace du comité ramène à son accueil.
 */
export function cheminRetour(
  valeur: unknown,
  parametres: readonly string[] = PARAMETRES_CONSERVES,
): string {
  if (typeof valeur !== "string") return ACCUEIL_COMITE;
  const [chemin, suite = ""] = valeur.split("#")[0].split("?");
  if (!CHEMIN_COMITE.test(chemin)) return ACCUEIL_COMITE;
  const recus = new URLSearchParams(suite);
  const conserves: Record<string, string> = {};
  for (const cle of parametres) {
    const recu = recus.get(cle);
    if (recu && /^[A-Za-z0-9_-]{1,40}$/.test(recu)) conserves[cle] = recu;
  }
  return construireLien(chemin, conserves);
}
