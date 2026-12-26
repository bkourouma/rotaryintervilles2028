// Limitation de débit du désabonnement. `src/server/debit` n'a pas de catégorie qui
// convienne, et partager un de ses compteurs bloquerait une autre page. Mêmes limites :
// compteurs EN MÉMOIRE, propres à chaque instance et remis à zéro au redémarrage.
import { headers } from "next/headers";

import { adresseClient } from "@/server/auth/appelant";
import { FACTEUR_ADRESSE_INCONNUE, FENETRE_MS, MAX_COMPTEURS } from "@/server/debit";
import { ErreurMetier } from "@/server/inscriptions/executer";

/** Large à dessein : plusieurs personnes partagent souvent la même connexion mobile. */
export const MAX_DESABONNEMENTS = 30;

const compteurs = new Map<string, { debut: number; nombre: number }>();

/** Compte une demande de l'appelant, ou lève `ErreurMetier` au-delà du seuil. */
export async function limiterDesabonnement(): Promise<void> {
  const adresse = adresseClient((await headers()).get("x-forwarded-for"));
  const cle = adresse ?? "inconnue";
  const maximum = MAX_DESABONNEMENTS * (adresse ? 1 : FACTEUR_ADRESSE_INCONNUE);
  const maintenant = Date.now();

  // L'ordre d'insertion est celui des débuts de fenêtre : les plus anciens d'abord.
  for (const [autre, { debut }] of compteurs) {
    if (debut > maintenant - FENETRE_MS && compteurs.size < MAX_COMPTEURS) break;
    compteurs.delete(autre);
  }

  const compteur = compteurs.get(cle) ?? { debut: maintenant, nombre: 0 };
  compteurs.set(cle, compteur);
  if (compteur.nombre >= maximum) {
    throw new ErreurMetier(
      "Trop de demandes ont été envoyées depuis votre connexion. " +
        "Veuillez patienter quelques minutes avant de réessayer.",
    );
  }
  compteur.nombre += 1;
}

/** Réservé aux tests. */
export function reinitialiserDebitDesabonnement(): void {
  compteurs.clear();
}
