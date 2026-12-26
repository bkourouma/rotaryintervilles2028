// Adaptateur de l'API WhatsApp Cloud de Meta : envoi d'un modèle approuvé.
// NON TESTÉ avec un compte réel.
//
// Documentation lue le 25/12/2026 (developers.facebook.com/documentation/business-messaging/
// whatsapp) : messages/send-messages, templates/overview, support/error-codes.
//
// L'API n'a pas de clé d'idempotence : renvoyer une demande déjà acceptée écrit deux fois à
// la même personne. Or la file ne reprend d'elle-même que les erreurs TEMPORAIRE. Cette
// nature est donc réservée aux cas où le message n'est certainement pas parti : connexion
// jamais établie, ou refus explicite de Meta qu'il documente comme passager. Dans le doute
// (délai dépassé, coupure, réponse illisible), l'erreur est DEFINITIVE et son code commence
// par « ISSUE_INCONNUE » : une personne vérifie avant de relancer.
import type { ConfigurationMeta } from "./configuration";
import { estE164 } from "./numero";
import { ErreurWhatsApp, type WhatsAppProvider } from "./types";

/** Durée totale d'un appel, lecture de la réponse comprise. */
const DELAI_ENVOI_MS = 15_000;

/** Refus que Meta demande de retenter plus tard. */
const CODES_TEMPORAIRES = new Set([
  2, // service indisponible ou surchargé
  4, // limite d'appels de l'application
  80007, // limite d'appels du compte
  130429, // débit d'envoi dépassé
  131000, // « failed to send », erreur inconnue
  131016, // service indisponible
  131056, // trop de messages au même destinataire
  131057, // compte en maintenance
  133004, // serveur indisponible
  2494100, // numéro en maintenance
]);

/** Échecs survenus avant toute connexion : la demande n'a pas pu partir. */
const CONNEXION_JAMAIS_ETABLIE = new Set([
  "ENOTFOUND",
  "EAI_AGAIN",
  "ECONNREFUSED",
  "UND_ERR_CONNECT_TIMEOUT",
]);

type Json = Record<string, unknown>;
const objetDe = (valeur: unknown): Json =>
  typeof valeur === "object" && valeur !== null ? (valeur as Json) : {};

const definitive = (code: string) => new ErreurWhatsApp("DEFINITIVE", code);

/** N'en reprend que la classe : le message d'origine peut citer l'adresse appelée. */
function erreurReseau(erreur: unknown): ErreurWhatsApp {
  if (objetDe(erreur).name === "TimeoutError") return definitive("ISSUE_INCONNUE_DELAI");
  const code = objetDe(objetDe(erreur).cause).code;
  return typeof code === "string" && CONNEXION_JAMAIS_ETABLIE.has(code)
    ? new ErreurWhatsApp("TEMPORAIRE", "CONNEXION_IMPOSSIBLE")
    : definitive("ISSUE_INCONNUE_RESEAU");
}

function erreurDeReponse(http: number, corps: unknown): ErreurWhatsApp {
  const code = objetDe(objetDe(corps).error).code;
  // Meta recommande de se fier au code d'erreur plutôt qu'au statut HTTP.
  if (Number.isSafeInteger(code)) {
    const nature = CODES_TEMPORAIRES.has(code as number) ? "TEMPORAIRE" : "DEFINITIVE";
    return new ErreurWhatsApp(nature, `META_${code}`);
  }
  if (http === 429) return new ErreurWhatsApp("TEMPORAIRE", "HTTP_429");
  // Erreur d'un relais, sans réponse de l'API : la demande a pu être traitée.
  return definitive(http >= 500 ? `ISSUE_INCONNUE_HTTP_${http}` : `HTTP_${http}`);
}

/** Meta refuse les retours à la ligne, tabulations et longues suites d'espaces dans une variable. */
const enParametre = (valeur: string) => valeur.toWellFormed().replace(/\s+/g, " ").trim();

export function creerWhatsAppMeta(configuration: ConfigurationMeta): WhatsAppProvider {
  const { jeton, numeroId, versionApi } = configuration;
  const url = `https://graph.facebook.com/${versionApi}/${numeroId}/messages`;

  return {
    async envoyerModele({ destinataire, modele, langue, parametres }) {
      if (!estE164(destinataire)) throw definitive("NUMERO_INVALIDE");
      const textes = parametres.map(enParametre);
      if (textes.includes("")) throw definitive("PARAMETRE_VIDE");

      let reponse: Response;
      let corps: unknown;
      try {
        reponse = await fetch(url, {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            Authorization: `Bearer ${jeton}`,
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            recipient_type: "individual",
            // Avec le « + » : sans lui, Meta ajoute l'indicatif du numéro expéditeur.
            to: destinataire,
            type: "template",
            template: {
              name: modele,
              language: { code: langue },
              ...(textes.length > 0 && {
                components: [
                  { type: "body", parameters: textes.map((text) => ({ type: "text", text })) },
                ],
              }),
            },
          }),
          cache: "no-store",
          // Le jeton et le numéro ne suivent aucune redirection : le 3xx est lu comme un refus.
          redirect: "manual",
          signal: AbortSignal.timeout(DELAI_ENVOI_MS),
        });
        const texte = await reponse.text();
        try {
          corps = JSON.parse(texte);
        } catch {
          corps = undefined;
        }
      } catch (erreur) {
        throw erreurReseau(erreur);
      }

      if (!reponse.ok) throw erreurDeReponse(reponse.status, corps);
      const messages = objetDe(corps).messages;
      const identifiant = objetDe(Array.isArray(messages) ? messages[0] : undefined).id;
      // Accepté, mais sans identifiant : le message est sans doute parti.
      if (typeof identifiant !== "string" || identifiant === "") {
        throw definitive("ISSUE_INCONNUE_REPONSE");
      }
      return { identifiant };
    },
  };
}
