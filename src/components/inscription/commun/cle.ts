// Clé d’idempotence d’une création : la même tant que ce qui part ne change pas, pour qu’un envoi
// répété (réponse perdue, page rechargée) ne crée qu’un dossier. Ne lève jamais.
import type { Genre } from "@/components/inscription/paiement/logique";

export type Stockage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const PREFIXE = "daloa2028.inscription.cle.";
/** Repli quand la mémoire de session est refusée. */
const memoire = new Map<Genre, string>();

function stockageSession(): Stockage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

/** 32 caractères ; `getRandomValues` existe aussi hors connexion sécurisée, pas `randomUUID`. */
function nouvelleCle(): string {
  const octets = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(octets, (octet) => octet.toString(16).padStart(2, "0")).join("");
}

export function cleDEnvoi(
  genre: Genre,
  entree: object,
  stockage: Stockage | null = stockageSession(),
): string {
  const empreinte = JSON.stringify(entree);
  try {
    let lu: string | null | undefined;
    try {
      lu = stockage?.getItem(PREFIXE + genre);
    } catch {
      // Mémoire de session illisible : le repli suffit.
    }
    const garde: unknown = JSON.parse(lu ?? memoire.get(genre) ?? "null");
    const { empreinte: avant, cle } = (garde ?? {}) as Record<string, unknown>;
    if (avant === empreinte && typeof cle === "string") return cle;
  } catch {
    // Contenu corrompu : nouvelle clé.
  }
  const cle = nouvelleCle();
  const valeur = JSON.stringify({ empreinte, cle });
  memoire.set(genre, valeur);
  try {
    stockage?.setItem(PREFIXE + genre, valeur);
  } catch {
    // Stockage plein ou refusé : la clé reste en mémoire de la page.
  }
  return cle;
}

/** Dossier créé : la clé a servi, et la saisie gardée avec elle n’a plus lieu d’être. */
export function oublierCle(genre: Genre, stockage: Stockage | null = stockageSession()): void {
  memoire.delete(genre);
  try {
    stockage?.removeItem(PREFIXE + genre);
  } catch {
    // Rien à effacer si le stockage est indisponible.
  }
}
