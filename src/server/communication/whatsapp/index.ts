import { lireConfigurationMeta } from "./configuration";
import { creerWhatsAppMeta } from "./meta";
import type { WhatsAppProvider } from "./types";

export * from "./types";

/** `undefined` : aucun remplacement. */
let remplacant: WhatsAppProvider | null | undefined;

/**
 * Prestataire choisi par `WHATSAPP_PROVIDER`, ou `null` si l'envoi automatique n'est pas
 * configuré : le canal par lien reste alors le seul proposé.
 */
export function obtenirWhatsApp(): WhatsAppProvider | null {
  if (remplacant !== undefined) return remplacant;
  const configuration = lireConfigurationMeta();
  return configuration && creerWhatsAppMeta(configuration);
}

/** Réservé aux tests. `undefined` rétablit la configuration. */
export function definirWhatsApp(provider: WhatsAppProvider | null | undefined): void {
  remplacant = provider;
}
