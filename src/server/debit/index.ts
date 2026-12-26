// Limitation de débit des actions publiques, par fenêtre glissante.
// Les compteurs vivent EN MÉMOIRE : ils sont remis à zéro au redémarrage et
// propres à chaque instance du serveur.
import { headers } from "next/headers";

import { adresseClient } from "@/server/auth/appelant";
import { ErreurMetier } from "@/server/inscriptions/executer";

export const FENETRE_MS = 10 * 60 * 1000;

/**
 * Demandes admises par client et par fenêtre. Larges à dessein : plusieurs
 * personnes partagent souvent la même connexion mobile.
 */
export const SEUILS = {
  dossier: 20,
  club: 10,
  suivi: 60,
  formule: 30,
  contact: 10,
  partenariat: 10,
  demarragePaiement: 30,
  declarationPaiement: 20,
} as const;

export type Categorie = keyof typeof SEUILS;

/** Le seau des adresses inconnues est partagé par tous : il est plus large. */
export const FACTEUR_ADRESSE_INCONNUE = 5;

/** Nombre maximal de compteurs conservés. */
export const MAX_COMPTEURS = 10_000;

// Dates des demandes admises. L'ordre d'insertion de la table va du compteur le
// moins récemment sollicité au plus récent.
const compteurs = new Map<string, number[]>();

/** Supprime les compteurs expirés, puis les plus anciens si la table est pleine. */
function liberer(maintenant: number): void {
  for (const [cle, dates] of compteurs) {
    const expire = (dates.at(-1) ?? 0) <= maintenant - FENETRE_MS;
    if (!expire && compteurs.size < MAX_COMPTEURS) return;
    compteurs.delete(cle);
  }
}

/** Compte une demande, ou lève `ErreurMetier` si le seuil est atteint. */
export function compter(categorie: Categorie, adresse: string | null): void {
  const maintenant = Date.now();
  const cle = `${categorie}|${adresse ?? "inconnue"}`;
  const maximum = SEUILS[categorie] * (adresse ? 1 : FACTEUR_ADRESSE_INCONNUE);
  const dates = (compteurs.get(cle) ?? []).filter((d) => d > maintenant - FENETRE_MS);

  compteurs.delete(cle);
  liberer(maintenant);

  // Un refus n'est pas compté : il ne prolonge pas l'attente.
  const admise = dates.length < maximum;
  if (admise) dates.push(maintenant);
  compteurs.set(cle, dates);
  if (admise) return;

  const minutes = Math.ceil((dates[0] + FENETRE_MS - maintenant) / 60_000);
  throw new ErreurMetier(
    "Trop de demandes ont été envoyées depuis votre connexion. " +
      `Veuillez patienter ${minutes} minute${minutes > 1 ? "s" : ""} avant de réessayer.`,
  );
}

/** En-têtes de la requête, ou `null` hors de toute requête (tests, scripts). */
async function entetes(): Promise<Headers | null> {
  try {
    return await headers();
  } catch (erreur) {
    if (erreur instanceof Error && erreur.message.includes("outside a request scope")) {
      return null;
    }
    throw erreur;
  }
}

/** Enveloppe `service` : au-delà du seuil, il n'est pas exécuté. */
export function limiter<D, T>(
  categorie: Categorie,
  service: (donnees: D) => Promise<T>,
): (donnees: D) => Promise<T> {
  return async (donnees) => {
    const requete = await entetes();
    if (requete) compter(categorie, adresseClient(requete.get("x-forwarded-for")));
    return service(donnees);
  };
}

export function nombreDeCompteurs(): number {
  return compteurs.size;
}

/** Réservé aux tests. */
export function reinitialiserDebit(): void {
  compteurs.clear();
}
