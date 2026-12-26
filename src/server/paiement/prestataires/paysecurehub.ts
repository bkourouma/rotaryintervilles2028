// Adaptateur PaySecureHub : paiement par redirection vers la page du prestataire.
//
// Source : guide d'intégration « Hub » du prestataire, lu le 26/12/2026.
//   Ouverture     POST /api/payhub-ws/build-away        -> { url, tokens, code, message }
//   Consultation  POST /api/airtime/status/transact     -> { providerId, payments: { state, amount… }, code }
//   Notification  POST vers `Url_Callback`              -> { codePaiement, montant, code, cleretour… }
// Les deux appels sont authentifiés par les en-têtes `ApiKey` et `MerchantId`.
//
// La notification n'est pas signée : elle ne sert qu'à désigner la transaction,
// dont l'état et le montant sont relus auprès du prestataire avec nos identifiants.
// Notre identifiant de transaction (120 bits aléatoires) n'est pas devinable ; le
// connaître ne permet que de déclencher cette relecture.
import { z } from "zod";

import { genererTransactionId } from "@/server/reference";

import type { ConfigPaySecureHub } from "../configuration";
import {
  type DemandePaiement,
  type EtatTransaction,
  PrestataireIndisponibleError,
  type PaymentProvider,
} from "../types";
import { CHEMIN_NOTIFICATION, CHEMIN_RETOUR } from "./cinetpay";

export const MONTANT_MIN_PAYSECUREHUB_FCFA = 100;
const LONGUEUR_MAX_TRANSACTION = 30;
const DELAI_OUVERTURE_MS = 15_000;
const DELAI_CONSULTATION_MS = 7_000;
/**
 * Au-delà, un paiement resté sans issue est tenu pour expiré et un nouveau lien est
 * ouvert : le prestataire n'annonce pas l'expiration de sa page de paiement. Un
 * succès tardif de l'ancien lien reste rapproché, par sa notification.
 */
export const VALIDITE_LIEN_MS = 60 * 60_000;

const INDICATIF_CI = "225";
const LONGUEUR_NUMERO_CI = 10;

// --- Notification reçue ---
const notificationSchema = z.object({
  codePaiement: z.string().trim().min(1).max(LONGUEUR_MAX_TRANSACTION),
});

/**
 * Ne retient que notre identifiant de transaction : statut et montant reçus sont
 * ignorés. Le corps est lu en JSON, à défaut comme un formulaire.
 */
export function lireNotification(corps: string): string | null {
  let brut: Record<string, unknown>;
  try {
    brut = objetDe(JSON.parse(corps));
  } catch {
    brut = Object.fromEntries(new URLSearchParams(corps));
  }
  const lu = notificationSchema.safeParse({
    codePaiement: brut.codePaiement ?? brut.code_paiement,
  });
  return lu.success ? lu.data.codePaiement : null;
}

// --- Appels HTTP ---
type Json = Record<string, unknown>;

const texteDe = (valeur: unknown) =>
  typeof valeur === "string" && valeur.trim() !== "" ? valeur.trim() : null;
function objetDe(valeur: unknown): Json {
  return typeof valeur === "object" && valeur !== null && !Array.isArray(valeur)
    ? (valeur as Json)
    : {};
}

async function appeler(
  config: ConfigPaySecureHub,
  chemin: string,
  corps: Json,
  delaiMs: number,
): Promise<{ http: number; donnees: Json }> {
  try {
    const reponse = await fetch(`${config.baseUrl}${chemin}`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ApiKey: config.apiKey,
        MerchantId: config.merchantId,
      },
      body: JSON.stringify(corps),
      cache: "no-store",
      // Les identifiants ne doivent suivre aucune redirection.
      redirect: "error",
      signal: AbortSignal.timeout(delaiMs),
    });
    let donnees: Json = {};
    try {
      donnees = objetDe(JSON.parse(await reponse.text()));
    } catch {
      // Réponse illisible : traitée comme une réponse vide.
    }
    return { http: reponse.status, donnees };
  } catch (erreur) {
    // Seul le type d'erreur est repris : ni identifiants ni données du payeur.
    const type = erreur instanceof Error ? erreur.name : "inconnue";
    throw new PrestataireIndisponibleError(
      `Prestataire de paiement injoignable (${type}).`,
    );
  }
}

const code200 = (donnees: Json) => Number(donnees.code) === 200;

/** `null` si le champ est absent ; `NaN` s'il est illisible, donc jamais égal. */
function lireMontant(valeur: unknown): number | null {
  if (valeur === undefined || valeur === null || valeur === "") return null;
  return typeof valeur === "number" || typeof valeur === "string"
    ? Number(valeur)
    : NaN;
}

/**
 * Numéro ivoirien à dix chiffres, tel que la page de paiement l'attend. Tout autre
 * numéro est omis : le payeur saisit le sien sur la page du prestataire.
 */
export function telephoneLocal(
  telephone: string | undefined,
): string | undefined {
  let chiffres = (telephone ?? "").replace(/\D/g, "");
  if (chiffres.startsWith("00")) chiffres = chiffres.slice(2);
  if (
    chiffres.startsWith(INDICATIF_CI) &&
    chiffres.length === INDICATIF_CI.length + LONGUEUR_NUMERO_CI
  ) {
    chiffres = chiffres.slice(INDICATIF_CI.length);
  }
  return chiffres.length === LONGUEUR_NUMERO_CI && chiffres.startsWith("0")
    ? chiffres
    : undefined;
}

const SUCCES = new Set(["SUCCESSFUL", "SUCCESS"]);
const ECHEC = /FAIL|CANCEL|REFUS|REJECT|ABANDON/;

/**
 * Seul `payments.state` fait foi. Sans lui (lien jamais utilisé, transaction
 * inconnue), la transaction reste en cours : rien ne dit qu'elle a échoué.
 */
export function interpreterEtat(
  donnees: Json,
  transactionId: string,
): EtatTransaction {
  const designee = texteDe(donnees.providerId) ?? texteDe(donnees.codePaiement);
  if (designee !== null && designee !== transactionId) {
    throw new PrestataireIndisponibleError(
      "Le prestataire a répondu pour une autre transaction.",
    );
  }
  const paiement = objetDe(donnees.payments);
  const etat = texteDe(paiement.state)?.toUpperCase();
  if (!etat) return { etat: "EN_COURS" };

  if (SUCCES.has(etat)) {
    if (donnees.code !== undefined && !code200(donnees)) {
      throw new PrestataireIndisponibleError(
        "Statut du prestataire incohérent.",
      );
    }
    return {
      etat: "REUSSIE",
      // Montant collecté hors frais : à confirmer au premier paiement réel. S'il
      // diffère du montant dû, le paiement passe « à vérifier » auprès du comité.
      montantFcfa: lireMontant(paiement.amount),
      devise: texteDe(paiement.currency),
      referencePrestataire: texteDe(paiement.transactionId),
    };
  }
  if (ECHEC.test(etat)) return { etat: "ECHOUEE" };
  if (etat.includes("EXPIRE")) return { etat: "EXPIREE" };
  return { etat: "EN_COURS" };
}

function corpsOuverture(
  config: ConfigPaySecureHub,
  demande: DemandePaiement,
): Json {
  const designation = `Inscription ${demande.reference}`;
  const telephone = telephoneLocal(demande.telephone);
  return {
    code_paiement: demande.transactionId,
    nom_usager: demande.nom.trim().slice(0, 60) || "Participant",
    prenom_usager: demande.prenoms.trim().slice(0, 60) || "Intervilles",
    ...(telephone && { telephone }),
    email: demande.email,
    libelle_article: designation,
    quantite: 1,
    montant: demande.montantFcfa,
    lib_order: designation,
    Url_Retour: `${config.appUrl}${CHEMIN_RETOUR}?reference=${encodeURIComponent(demande.reference)}`,
    Url_Callback: `${config.appUrl}${CHEMIN_NOTIFICATION}`,
  };
}

export function creerPrestatairePaySecureHub(
  config: ConfigPaySecureHub,
): PaymentProvider {
  return {
    prestataire: "PAYSECUREHUB",
    enLigne: true,
    validiteLienMs: VALIDITE_LIEN_MS,
    // 30 caractères au plus : 120 bits aléatoires restent non devinables.
    genererTransactionId: () =>
      genererTransactionId().slice(0, LONGUEUR_MAX_TRANSACTION),

    async ouvrir(demande) {
      const { http, donnees } = await appeler(
        config,
        "/api/payhub-ws/build-away",
        corpsOuverture(config, demande),
        DELAI_OUVERTURE_MS,
      );
      const url = texteDe(donnees.url);
      if (
        http < 200 ||
        http >= 300 ||
        !code200(donnees) ||
        !url?.startsWith("https://")
      ) {
        // Le message du prestataire n'est pas repris : il peut citer le payeur.
        throw new PrestataireIndisponibleError(
          `Ouverture du paiement refusée (HTTP ${http}, code ${String(donnees.code ?? "absent").slice(0, 10)}).`,
        );
      }
      return { urlPaiement: url, referencePrestataire: null };
    },

    async consulter(transactionId) {
      const { http, donnees } = await appeler(
        config,
        "/api/airtime/status/transact",
        { codePaiement: transactionId },
        DELAI_CONSULTATION_MS,
      );
      // Un échec est annoncé avec `code: 500` : le code HTTP ne suffit pas à trancher.
      if (http === 401 || http === 403) {
        throw new PrestataireIndisponibleError(
          `Identifiants du prestataire refusés (HTTP ${http}).`,
        );
      }
      return interpreterEtat(donnees, transactionId);
    },
  };
}
