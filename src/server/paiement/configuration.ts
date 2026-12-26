// Choix du prestataire et lecture des variables d'environnement.
import type { Prestataire } from "@/server/validation/constantes";

export interface ConfigCinetPay {
  baseUrl: string;
  apiKey: string;
  apiPassword: string;
  appUrl: string;
  /** Confirmer un succès dont CinetPay ne communique pas le montant. */
  accepterSansMontant: boolean;
}

export interface ConfigPaySecureHub {
  baseUrl: string;
  apiKey: string;
  merchantId: string;
  appUrl: string;
}

const URL_PAYSECUREHUB = "https://rest-airtime.paysecurehub.com";

const URLS_CINETPAY = {
  sandbox: "https://api.cinetpay.net",
  production: "https://api.cinetpay.co",
} as const;

const enProduction = () => process.env.NODE_ENV === "production";

/**
 * La simulation permet de se déclarer payé : elle n'existe que si NODE_ENV vaut
 * explicitement `development` ou `test`.
 */
export function simulationPermise(): boolean {
  return process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test";
}

const variable = (nom: string) => process.env[nom]?.trim() ?? "";

function originePublique(): string | null {
  try {
    const url = new URL(variable("APP_URL"));
    if (url.protocol !== "https:" && (enProduction() || url.protocol !== "http:")) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

/** Configuration CinetPay, ou la liste de ce qui empêche de l'utiliser. */
export function lireConfigCinetPay():
  | { config: ConfigCinetPay; problemes?: undefined }
  | { config?: undefined; problemes: string[] } {
  const problemes: string[] = [];
  const apiKey = variable("CINETPAY_API_KEY");
  const apiPassword = variable("CINETPAY_API_PASSWORD");
  const environnement = variable("CINETPAY_ENVIRONNEMENT") || "sandbox";
  const appUrl = originePublique();

  if (!apiKey) problemes.push("CINETPAY_API_KEY absente");
  if (!apiPassword) problemes.push("CINETPAY_API_PASSWORD absente");
  if (!appUrl) problemes.push("APP_URL absente ou invalide (HTTPS exigé en production)");
  if (environnement !== "sandbox" && environnement !== "production") {
    problemes.push("CINETPAY_ENVIRONNEMENT doit valoir sandbox ou production");
  } else if (enProduction() && environnement === "sandbox") {
    // Un paiement fictif ne doit jamais solder un vrai dossier.
    problemes.push("bac à sable CinetPay interdit en production");
  } else if (environnement === "production" && apiKey.startsWith("sk_test_")) {
    problemes.push("clé de test utilisée avec l'environnement de production");
  }
  if (problemes.length > 0 || !appUrl) return { problemes };

  return {
    config: {
      baseUrl: URLS_CINETPAY[environnement as keyof typeof URLS_CINETPAY],
      apiKey,
      apiPassword,
      appUrl,
      accepterSansMontant: variable("CINETPAY_ACCEPTER_SANS_MONTANT") === "oui",
    },
  };
}

/**
 * Configuration PaySecureHub, ou la liste de ce qui empêche de l'utiliser. Le
 * prestataire n'a pas de bac à sable : avec ses identifiants, tout paiement est réel.
 */
export function lireConfigPaySecureHub():
  | { config: ConfigPaySecureHub; problemes?: undefined }
  | { config?: undefined; problemes: string[] } {
  const problemes: string[] = [];
  const apiKey = variable("PAYSECUREHUB_API_KEY");
  const merchantId = variable("PAYSECUREHUB_MERCHANT_ID");
  const appUrl = originePublique();

  if (!apiKey) problemes.push("PAYSECUREHUB_API_KEY absente");
  if (!merchantId) problemes.push("PAYSECUREHUB_MERCHANT_ID absent");
  if (!appUrl) problemes.push("APP_URL absente ou invalide (HTTPS exigé en production)");
  if (problemes.length > 0 || !appUrl) return { problemes };

  return { config: { baseUrl: URL_PAYSECUREHUB, apiKey, merchantId, appUrl } };
}

const avertissements = new Set<string>();

function avertirUneFois(message: string): void {
  if (avertissements.has(message)) return;
  avertissements.add(message);
  console.warn(`[paiement] ${message}`);
}

/** Prestataire réellement actif ; ne lève jamais d'erreur. */
export function choisirPrestataire(): Prestataire {
  const demande = variable("PAYMENT_PROVIDER").toLowerCase();
  const repli: Prestataire = simulationPermise() ? "SIMULATION" : "DECLARE";

  switch (demande) {
    case "":
      return repli;
    case "declare":
      return "DECLARE";
    case "simulation":
      if (!simulationPermise()) {
        avertirUneFois("simulation refusée hors développement : retombée sur « declare ».");
      }
      return repli;
    case "cinetpay": {
      const { problemes } = lireConfigCinetPay();
      if (!problemes) return "CINETPAY";
      avertirUneFois(
        `CinetPay inutilisable (${problemes.join(" ; ")}) : retombée sur « ${repli.toLowerCase()} ».`,
      );
      return repli;
    }
    case "paysecurehub": {
      const { problemes } = lireConfigPaySecureHub();
      if (!problemes) return "PAYSECUREHUB";
      avertirUneFois(
        `PaySecureHub inutilisable (${problemes.join(" ; ")}) : retombée sur « ${repli.toLowerCase()} ».`,
      );
      return repli;
    }
    default:
      avertirUneFois(
        `PAYMENT_PROVIDER inconnu : retombée sur « ${repli.toLowerCase()} ».`,
      );
      return repli;
  }
}
