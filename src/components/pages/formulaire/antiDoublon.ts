// Protection contre le double envoi, y compris sans JavaScript. Module serveur.
// La mémoire est propre à chaque instance et vidée au redémarrage.
import { createHash } from "node:crypto";

import type { Resultat } from "@/server/types";

export const DUREE_DOUBLON_MS = 2 * 60 * 1000;
const MAX_EMPREINTES = 1000;

/**
 * Une soumission strictement identique reçue dans les deux minutes n’est pas rejouée :
 * elle partage le résultat de la première. Un échec n’est pas mémorisé.
 * Seule une empreinte est gardée, jamais les données saisies.
 */
export function creerAntiDoublon(duree = DUREE_DOUBLON_MS) {
  const recentes = new Map<string, { expire: number; resultat: Promise<Resultat> }>();

  return function unique(
    formulaire: string,
    entree: Record<string, string>,
    envoyer: () => Promise<Resultat>,
  ): Promise<Resultat> {
    const maintenant = Date.now();
    // L’ordre d’insertion est celui des expirations.
    for (const [cle, { expire }] of recentes) {
      if (expire > maintenant && recentes.size < MAX_EMPREINTES) break;
      recentes.delete(cle);
    }

    const empreinte = createHash("sha256")
      .update(JSON.stringify([formulaire, entree]))
      .digest("hex");
    const connue = recentes.get(empreinte);
    if (connue) return connue.resultat;

    const resultat = envoyer();
    recentes.set(empreinte, { expire: maintenant + duree, resultat });
    const oublier = () => {
      recentes.delete(empreinte);
    };
    resultat.then((r) => {
      if (!r.ok) oublier();
    }, oublier);
    return resultat;
  };
}
