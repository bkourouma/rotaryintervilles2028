// Transport SMTP (nodemailer). TLS obligatoire et certificat vérifié : TLS implicite sur
// le port 465, STARTTLS exigé ailleurs. Seule exception à STARTTLS : un serveur sur la
// machine elle-même (outil de test local), dont le trafic ne sort pas.
import { createTransport } from "nodemailer";

import type { Mailer } from "./mailer";

export interface ConfigurationSmtp {
  hote: string;
  port: number;
  identifiant: string;
  motDePasse: string;
  expediteur: string;
}

const PORT_DEFAUT = 587;
const HOTES_LOCAUX = new Set(["localhost", "127.0.0.1", "::1"]);

// Bornes en millisecondes : un serveur lent ne doit pas retenir une inscription.
const DELAI_CONNEXION = 10_000;
const DELAI_INACTIVITE = 10_000;
// Durée totale d'un envoi : les bornes ci-dessus repartent à chaque étape ou octet reçu.
const DELAI_TOTAL = 15_000;

/** `null` tant que SMTP_HOST ou SMTP_FROM est vide : rien n'est alors envoyé. */
export function lireConfigurationSmtp(
  env: Record<string, string | undefined>,
): ConfigurationSmtp | null {
  const hote = env.SMTP_HOST?.trim();
  const expediteur = env.SMTP_FROM?.trim();
  if (!hote || !expediteur) return null;
  const port = Number(env.SMTP_PORT?.trim() || PORT_DEFAUT);
  return {
    hote,
    port: Number.isInteger(port) && port > 0 && port < 65536 ? port : PORT_DEFAUT,
    identifiant: env.SMTP_USER?.trim() ?? "",
    motDePasse: env.SMTP_PASSWORD ?? "",
    expediteur,
  };
}

/** Retire retours à la ligne et caractères de contrôle d'une valeur d'en-tête. */
export function enTete(valeur: string): string {
  return valeur.replace(/[\u0000-\u001f\u007f\u0085\u2028\u2029]+/g, " ").trim();
}

// Une seule adresse nue : ni liste, ni nom affiché, ni en-tête ajouté.
const ADRESSE_SIMPLE = /^[^\s<>()[\]\\,;:"@]+@[^\s<>()[\]\\,;:"@]+$/;

class AdresseRefusee extends Error {}
class DelaiEnvoiDepasse extends Error {}

/**
 * Rejette après `DELAI_TOTAL`. L'envoi n'est pas interrompu pour autant : un message
 * signalé en échec peut encore partir.
 */
async function bornerEnvoi(envoi: Promise<unknown>): Promise<void> {
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<never>((_, rejeter) => {
    minuteur = setTimeout(
      () => rejeter(new DelaiEnvoiDepasse("Délai d'envoi dépassé.")),
      DELAI_TOTAL,
    );
  });
  try {
    await Promise.race([envoi, limite]);
  } finally {
    clearTimeout(minuteur);
  }
}

/** DEFINITIVE : retenter ne servirait à rien. INCONNUE : le message est peut-être parti. */
export type NatureEchec = "TEMPORAIRE" | "DEFINITIVE" | "INCONNUE";

// Aucune donnée n'a encore été transmise au serveur quand ces échecs surviennent.
const AVANT_ENVOI = new Set(["EDNS", "ETLS", "EAUTH"]);
const DELAIS_AVANT_ENVOI = new Set(["CONNECT_TIMEOUT", "GREETING_TIMEOUT", "UPGRADE_TIMEOUT"]);

/**
 * Classe un échec d'envoi SMTP. `code` ne contient que la classe ou le code de l'erreur :
 * son message peut citer une adresse.
 */
export function natureErreurSmtp(erreur: unknown): { nature: NatureEchec; code: string } {
  if (erreur instanceof AdresseRefusee) return { nature: "DEFINITIVE", code: "ADRESSE_REFUSEE" };
  if (erreur instanceof DelaiEnvoiDepasse) return { nature: "INCONNUE", code: "DELAI_DEPASSE" };
  const { responseCode, code, originalCode, syscall, timeoutType } = (erreur ?? {}) as {
    responseCode?: unknown;
    code?: unknown;
    originalCode?: unknown;
    syscall?: unknown;
    timeoutType?: unknown;
  };
  if (typeof responseCode === "number" && responseCode >= 400) {
    return {
      nature: responseCode >= 500 ? "DEFINITIVE" : "TEMPORAIRE",
      code: `SMTP_${responseCode}`,
    };
  }
  const nom = typeof code === "string" && /^[A-Z_]{1,40}$/.test(code) ? code : "ERREUR";
  const rienTransmis =
    AVANT_ENVOI.has(nom) ||
    (nom === "ETIMEDOUT" && DELAIS_AVANT_ENVOI.has(String(timeoutType))) ||
    originalCode === "ECONNREFUSED" ||
    syscall === "connect" ||
    syscall === "getaddrinfo";
  return { nature: rienTransmis ? "TEMPORAIRE" : "INCONNUE", code: nom };
}

export function creerMailerSmtp(configuration: ConfigurationSmtp): Mailer {
  const { hote, port, identifiant, motDePasse, expediteur } = configuration;
  const tlsImplicite = port === 465;
  let transport: ReturnType<typeof createTransport> | undefined;

  return {
    async envoyer({ a, sujet, texte }) {
      // Le message d'erreur ne cite pas l'adresse : il peut finir dans un journal.
      if (!ADRESSE_SIMPLE.test(a)) throw new AdresseRefusee("Adresse de destination refusée.");
      transport ??= createTransport({
        host: hote,
        port,
        secure: tlsImplicite,
        requireTLS: !tlsImplicite && !HOTES_LOCAUX.has(hote.toLowerCase()),
        tls: { rejectUnauthorized: true, minVersion: "TLSv1.2" },
        ...(identifiant && motDePasse && { auth: { user: identifiant, pass: motDePasse } }),
        connectionTimeout: DELAI_CONNEXION,
        greetingTimeout: DELAI_CONNEXION,
        dnsTimeout: DELAI_CONNEXION,
        socketTimeout: DELAI_INACTIVITE,
        disableFileAccess: true,
        disableUrlAccess: true,
      });
      await bornerEnvoi(
        transport.sendMail({
          from: enTete(expediteur),
          // Objet : l'adresse n'est pas réanalysée comme une liste.
          to: { name: "", address: a },
          subject: enTete(sujet),
          text: texte,
        }),
      );
    },
  };
}
