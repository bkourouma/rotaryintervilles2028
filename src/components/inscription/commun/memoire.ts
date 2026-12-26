// Dossiers gardés le temps de la session du navigateur (survivent au rechargement) :
// - le dernier dossier vu, créé ou seulement consulté, que le suivi rouvre ;
// - le dernier dossier CRÉÉ ici, par genre, le seul que les pages d’inscription reprennent.
import { STATUTS_DOSSIER, type StatutDossier } from "@/server/validation/constantes";

export interface DossierMemorise {
  genre: "dossier" | "club";
  reference: string;
  email: string;
  montantFcfa: number;
  statut: StatutDossier;
  /** Le paiement en ligne refuse ce montant ; gardé pour le rechargement de la page. */
  virementRequis?: boolean;
}

const CLE = "daloa2028.dossier";
const CLES_CREATION: Record<DossierMemorise["genre"], string> = {
  dossier: "daloa2028.cree.dossier",
  club: "daloa2028.cree.club",
};

/** `null` si le stockage est absent ou interdit (navigation privée, rendu serveur). */
function stockage(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

function estDossier(valeur: unknown): valeur is DossierMemorise {
  if (typeof valeur !== "object" || valeur === null) return false;
  const d = valeur as Record<string, unknown>;
  return (
    (d.genre === "dossier" || d.genre === "club") &&
    typeof d.reference === "string" &&
    d.reference !== "" &&
    typeof d.email === "string" &&
    d.email !== "" &&
    Number.isInteger(d.montantFcfa) &&
    (d.montantFcfa as number) >= 0 &&
    (STATUTS_DOSSIER as readonly unknown[]).includes(d.statut)
  );
}

function ecrire(cle: string, dossier: DossierMemorise): void {
  const { genre, reference, email, montantFcfa, statut, virementRequis } = dossier;
  const garde = { genre, reference, email, montantFcfa, statut };
  try {
    stockage()?.setItem(
      cle,
      JSON.stringify(virementRequis === true ? { ...garde, virementRequis } : garde),
    );
  } catch {
    // Stockage plein ou refusé : le parcours continue sans mémoire.
  }
}

function lire(cle: string): DossierMemorise | null {
  try {
    const brut = stockage()?.getItem(cle);
    if (!brut) return null;
    const valeur: unknown = JSON.parse(brut);
    return estDossier(valeur) ? valeur : null;
  } catch {
    return null;
  }
}

function effacer(cle: string): void {
  try {
    stockage()?.removeItem(cle);
  } catch {
    // Rien à effacer si le stockage est inaccessible.
  }
}

/** Dossier que ce navigateur vient de créer. */
export function memoriserCreation(dossier: DossierMemorise): void {
  ecrire(CLES_CREATION[dossier.genre], dossier);
  ecrire(CLE, dossier);
}

/**
 * Dossier consulté, payé ou déclaré. S’il a été créé ici, sa copie suit le nouveau statut ;
 * sinon il ne devient pas « créé », et le dossier réellement créé reste intact.
 */
export function memoriserDossier(dossier: DossierMemorise): void {
  const cree = lireDossierCree(dossier.genre);
  const meme = cree?.reference === dossier.reference;
  // Sans indication nouvelle, celle de la création vaut tant que le montant ne change pas.
  const garde =
    meme && dossier.virementRequis === undefined && cree.montantFcfa === dossier.montantFcfa
      ? { ...dossier, virementRequis: cree.virementRequis }
      : dossier;
  ecrire(CLE, garde);
  if (meme) ecrire(CLES_CREATION[dossier.genre], garde);
}

/** Dernier dossier vu, quelle que soit son origine. */
export function lireDossierMemorise(): DossierMemorise | null {
  return lire(CLE);
}

/** Dossier créé pendant cette session, s’il y en a un. */
export function lireDossierCree(genre: DossierMemorise["genre"]): DossierMemorise | null {
  const dossier = lire(CLES_CREATION[genre]);
  return dossier?.genre === genre ? dossier : null;
}

/** Oublie le dernier dossier vu ; un dossier créé reste repris par sa page d’inscription. */
export function oublierDossier(): void {
  effacer(CLE);
}

/** Oublie le dossier créé, avant une nouvelle inscription du même genre. */
export function oublierCreation(genre: DossierMemorise["genre"]): void {
  if (lire(CLE)?.reference === lireDossierCree(genre)?.reference) effacer(CLE);
  effacer(CLES_CREATION[genre]);
}
