// Adaptateur CinetPay, API REST v1 (`/v1/oauth/login`, `/v1/payment`).
//
// Sources lues le 25/12/2026 : SDK de l'organisation GitHub `cinetpay`
// (cinetpay-php-sdk 3.0.1, cinetpay-js 0.1.1, cinetpay-seamless). L'ancienne API
// « checkout v2 » (site_id, en-tête x-token HMAC) n'est pas utilisée : ses hôtes
// n'existent plus dans le DNS. La v1 n'a pas de signature HMAC : chaque
// transaction reçoit à l'initialisation un `notify_token` secret, que CinetPay
// répète dans la notification.
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";

import { genererTransactionId } from "@/server/reference";

import type { ConfigCinetPay } from "../configuration";
import {
  DEVISE,
  type EtatTransaction,
  PrestataireIndisponibleError,
  type PaymentProvider,
} from "../types";

export const MONTANT_MIN_FCFA = 100;
export const MONTANT_MAX_FCFA = 2_500_000;
const LONGUEUR_MAX_TRANSACTION = 30;
const LONGUEUR_MAX_URL = 120;
const DELAI_OUVERTURE_MS = 15_000;
// CinetPay attend la réponse à sa notification en moins de 10 secondes.
const DELAI_CONSULTATION_MS = 7_000;

export const CHEMIN_NOTIFICATION = "/api/paiement/notification";
export const CHEMIN_RETOUR = "/inscription/paiement/retour";

const sha256 = (valeur: string) => createHash("sha256").update(valeur).digest("hex");

// --- Empreinte du jeton de notification ---
// Seule l'empreinte est conservée (`Paiement.empreinteJeton`), jamais le jeton.

export function jetonValable(jeton: string, empreinte: string | null): boolean {
  if (!empreinte) return false;
  const attendue = Buffer.from(empreinte, "hex");
  const recue = Buffer.from(sha256(jeton), "hex");
  return attendue.length === recue.length && timingSafeEqual(attendue, recue);
}

// --- Notification reçue ---
const notificationSchema = z.object({
  notify_token: z.string().min(1).max(200),
  merchant_transaction_id: z.string().min(1).max(LONGUEUR_MAX_TRANSACTION),
});

export interface NotificationCinetPay {
  jeton: string;
  transactionId: string;
}

/**
 * Ne retient que notre identifiant et le jeton : statut, montant et identifiant
 * CinetPay reçus sont ignorés, ils sont relus auprès de CinetPay.
 */
export function lireNotification(
  corps: string,
  typeContenu: string | null,
): NotificationCinetPay | null {
  let brut: unknown;
  if (typeContenu?.includes("application/x-www-form-urlencoded")) {
    brut = Object.fromEntries(new URLSearchParams(corps));
  } else {
    try {
      brut = JSON.parse(corps);
    } catch {
      return null;
    }
  }
  const lu = notificationSchema.safeParse(brut);
  if (!lu.success) return null;
  const { notify_token: jeton, merchant_transaction_id: transactionId } = lu.data;
  return { jeton, transactionId };
}

// --- Appels HTTP ---
type Json = Record<string, unknown>;

const jetonsAcces = new Map<string, { valeur: string; expireLe: number }>();

/** Oublie les jetons d'accès conservés en mémoire (tests). */
export function oublierJetonsAcces(): void {
  jetonsAcces.clear();
}

const texteDe = (valeur: unknown) =>
  typeof valeur === "string" && valeur !== "" ? valeur : null;
const objetDe = (valeur: unknown): Json =>
  typeof valeur === "object" && valeur !== null && !Array.isArray(valeur)
    ? (valeur as Json)
    : {};

async function appeler(
  config: ConfigCinetPay,
  methode: "GET" | "POST",
  chemin: string,
  signal: AbortSignal,
  options: { corps?: Json; jeton?: string } = {},
): Promise<{ http: number; donnees: Json }> {
  try {
    const reponse = await fetch(`${config.baseUrl}${chemin}`, {
      method: methode,
      headers: {
        Accept: "application/json",
        ...(options.corps && { "Content-Type": "application/json" }),
        ...(options.jeton && { Authorization: `Bearer ${options.jeton}` }),
      },
      body: options.corps && JSON.stringify(options.corps),
      cache: "no-store",
      // Les identifiants ne doivent suivre aucune redirection.
      redirect: "error",
      signal,
    });
    return { http: reponse.status, donnees: objetDe(await reponse.json()) };
  } catch (erreur) {
    // Seul le type d'erreur est repris : ni identifiants ni données du payeur.
    const type = erreur instanceof Error ? erreur.name : "inconnue";
    throw new PrestataireIndisponibleError(`CinetPay injoignable (${type}).`);
  }
}

async function obtenirJetonAcces(
  config: ConfigCinetPay,
  signal: AbortSignal,
  renouveler = false,
): Promise<string> {
  const cle = sha256([config.baseUrl, config.apiKey, config.apiPassword].join("\0"));
  const connu = jetonsAcces.get(cle);
  if (!renouveler && connu && Date.now() < connu.expireLe) return connu.valeur;

  const { http, donnees } = await appeler(config, "POST", "/v1/oauth/login", signal, {
    corps: { api_key: config.apiKey, api_password: config.apiPassword },
  });
  // Deux formes de réponse sont admises par le SDK PHP.
  const imbrique = objetDe(donnees.data);
  const valeur = texteDe(donnees.access_token) ?? texteDe(imbrique.token);
  if (http < 200 || http >= 300 || !valeur) {
    throw new PrestataireIndisponibleError(`Connexion à CinetPay refusée (HTTP ${http}).`);
  }
  const duree = Number(donnees.expires_in ?? imbrique.expires_in ?? 300);
  jetonsAcces.set(cle, {
    valeur,
    expireLe: Date.now() + Math.max(0, (Number.isFinite(duree) ? duree : 300) - 30) * 1000,
  });
  return valeur;
}

const JETON_REFUSE = ["EXPIRED_TOKEN", "INVALID_TOKEN"];

async function appelerAuthentifie(
  config: ConfigCinetPay,
  methode: "GET" | "POST",
  chemin: string,
  delaiMs: number,
  corps?: Json,
): Promise<Json> {
  // Un seul délai pour l'ensemble des appels.
  const signal = AbortSignal.timeout(delaiMs);
  let jeton = await obtenirJetonAcces(config, signal);
  let reponse = await appeler(config, methode, chemin, signal, { corps, jeton });
  if (reponse.http === 401 || JETON_REFUSE.includes(String(reponse.donnees.status))) {
    jeton = await obtenirJetonAcces(config, signal, true);
    reponse = await appeler(config, methode, chemin, signal, { corps, jeton });
  }
  const { http, donnees } = reponse;
  if (http < 200 || http >= 300) {
    throw new PrestataireIndisponibleError(
      `Réponse CinetPay refusée (HTTP ${http}, ${String(donnees.status ?? "sans statut")}).`,
    );
  }
  return donnees;
}

/** `null` si le champ est absent ; `NaN` s'il est illisible, donc jamais égal. */
function lireMontant(valeur: unknown): number | null {
  if (valeur === undefined || valeur === null || valeur === "") return null;
  return typeof valeur === "number" || typeof valeur === "string" ? Number(valeur) : NaN;
}

function interpreterEtat(donnees: Json): EtatTransaction {
  switch (donnees.status) {
    case "SUCCESS":
      if (donnees.code !== undefined && Number(donnees.code) !== 100) {
        throw new PrestataireIndisponibleError("Statut CinetPay incohérent.");
      }
      return {
        etat: "REUSSIE",
        montantFcfa: lireMontant(donnees.amount),
        devise: texteDe(donnees.currency),
        referencePrestataire: texteDe(donnees.transaction_id),
      };
    case "FAILED":
    case "INSUFFICIENT_BALANCE":
      return { etat: "ECHOUEE" };
    case "EXPIRED":
      return { etat: "EXPIREE" };
    default:
      return { etat: "EN_COURS" };
  }
}

export function creerPrestataireCinetPay(config: ConfigCinetPay): PaymentProvider {
  return {
    prestataire: "CINETPAY",
    enLigne: true,
    // 30 caractères au plus : 120 bits aléatoires restent non devinables.
    genererTransactionId: () => genererTransactionId().slice(0, LONGUEUR_MAX_TRANSACTION),

    async ouvrir(demande) {
      const retour = (issue: string) =>
        `${config.appUrl}${CHEMIN_RETOUR}?reference=${encodeURIComponent(demande.reference)}&issue=${issue}`;
      const urls = {
        success_url: retour("succes"),
        failed_url: retour("echec"),
        notify_url: `${config.appUrl}${CHEMIN_NOTIFICATION}`,
      };
      if (Object.values(urls).some((url) => url.length > LONGUEUR_MAX_URL)) {
        throw new PrestataireIndisponibleError("APP_URL est trop longue pour CinetPay.");
      }

      const donnees = await appelerAuthentifie(
        config,
        "POST",
        "/v1/payment",
        DELAI_OUVERTURE_MS,
        {
          currency: DEVISE,
          merchant_transaction_id: demande.transactionId,
          amount: demande.montantFcfa,
          lang: "fr",
          designation: `Inscription ${demande.reference}`,
          client_email: demande.email,
          client_first_name: demande.prenoms,
          client_last_name: demande.nom,
          ...urls,
          channel: "PUSH",
          direct_pay: false,
        },
      );

      const url = texteDe(donnees.payment_url);
      const jeton = texteDe(donnees.notify_token);
      // Sans `notify_token`, aucune notification ne pourrait être authentifiée.
      if (
        !url?.startsWith("https://") ||
        !jeton ||
        donnees.merchant_transaction_id !== demande.transactionId
      ) {
        throw new PrestataireIndisponibleError(
          `Ouverture CinetPay incomplète (${String(donnees.status ?? "sans statut")}).`,
        );
      }
      return {
        urlPaiement: url,
        empreinteJeton: sha256(jeton),
        referencePrestataire: texteDe(donnees.transaction_id),
      };
    },

    async consulter(transactionId) {
      const donnees = await appelerAuthentifie(
        config,
        "GET",
        `/v1/payment/${encodeURIComponent(transactionId)}`,
        DELAI_CONSULTATION_MS,
      );
      if (donnees.merchant_transaction_id !== transactionId) {
        throw new PrestataireIndisponibleError(
          "CinetPay a répondu pour une autre transaction.",
        );
      }
      return interpreterEtat(donnees);
    },
  };
}
