import type { Resultat } from "@/server/types";

export const MESSAGE_RESEAU =
  "Impossible de joindre le serveur. Vérifiez votre connexion, puis réessayez.";

/** Appelle une action serveur ; un réseau coupé ou une exception devient une erreur générale. */
export async function appelerAction<T extends object>(
  appel: () => Promise<Resultat<T>>,
): Promise<Resultat<T>> {
  try {
    const resultat = await appel();
    // Une réponse absente (déploiement en cours, proxy) ne doit pas faire planter l’écran.
    if (resultat) return resultat;
  } catch {
    // Même message dans les deux cas : la cause n’aide pas le visiteur.
  }
  return { ok: false, erreurs: { _global: [MESSAGE_RESEAU] } };
}
