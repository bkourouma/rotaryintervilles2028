// Variables d'environnement du canal WhatsApp par API. Relues à chaque appel.

export interface ConfigurationMeta {
  jeton: string;
  numeroId: string;
  versionApi: string;
}

/** Version citée par la documentation de Meta le 25/12/2026. Chacune expire après deux ans environ. */
export const VERSION_API_DEFAUT = "v27.0";

const variable = (nom: string) => process.env[nom]?.trim() ?? "";

/** `null` si `WHATSAPP_PROVIDER` ne vaut pas « meta » ou si une valeur manque ou est illisible. */
export function lireConfigurationMeta(): ConfigurationMeta | null {
  if (variable("WHATSAPP_PROVIDER").toLowerCase() !== "meta") return null;
  const jeton = variable("WHATSAPP_TOKEN");
  const numeroId = variable("WHATSAPP_PHONE_NUMBER_ID");
  const versionApi = variable("WHATSAPP_API_VERSION") || VERSION_API_DEFAUT;
  // Le jeton va dans un en-tête, les deux autres dans l'adresse appelée.
  if (!/^[\x21-\x7e]+$/.test(jeton) || !/^\d+$/.test(numeroId)) return null;
  if (!/^v\d+\.\d+$/.test(versionApi)) return null;
  return { jeton, numeroId, versionApi };
}

/** Clé secrète de l'application Meta, qui signe les notifications. Vide : tout est refusé. */
export const secretWebhook = () => variable("WHATSAPP_APP_SECRET");

const LONGUEUR_MIN_JETON = 32;

/**
 * Jeton choisi par le comité et recopié chez Meta. Vide (absent ou de moins de 32
 * caractères) : tout est refusé.
 */
export function jetonAbonnement(): string {
  const jeton = variable("WHATSAPP_VERIFY_TOKEN");
  return jeton.length >= LONGUEUR_MIN_JETON ? jeton : "";
}
