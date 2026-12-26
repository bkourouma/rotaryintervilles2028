// Vérification d’un brouillon : ce qui partirait MAINTENANT, et l’empreinte de ce qui est
// affiché. La page l’affiche ; le lancement la recalcule et refuse au moindre écart. Côté
// serveur seulement ; session et droits sont contrôlés par les lectures du moteur.
import { createHash } from "node:crypto";

import { apercuAudience, apercuMessage } from "@/server/communication/actions/audiences";
import { lireCampagne, listerCampagnes } from "@/server/communication/actions/campagnes";
import type { ApercuAudience, ApercuMessage } from "@/server/communication/audiences/apercus";
import { courrielPossible } from "@/server/communication/campagnes/figer";
import type { DetailCampagne } from "@/server/communication/campagnes/lectures";
import { MESSAGES_CAMPAGNE } from "@/server/communication/campagnes/messages";
import { signaturePossible } from "@/server/communication/desabonnement/jeton";
import { obtenirWhatsApp } from "@/server/communication/whatsapp";
import type { Resultat } from "@/server/types";

import { passagesACompleter, phrasePassages } from "./message";

/** Ce que le site sait envoyer en ce moment. */
export interface CanauxPossibles {
  courriel: boolean;
  whatsappAutomatique: boolean;
  /** Le lien de désabonnement, exigé par tout message d’information. */
  desabonnement: boolean;
}

export function canauxPossibles(): CanauxPossibles {
  const site = process.env.APP_URL?.trim() ?? "";
  return {
    courriel: courrielPossible(),
    whatsappAutomatique: obtenirWhatsApp() !== null,
    desabonnement: /^https?:\/\//.test(site) && URL.canParse(site) && signaturePossible(),
  };
}

type Brouillon = Pick<
  DetailCampagne,
  | "canal"
  | "modeWhatsApp"
  | "categorie"
  | "objet"
  | "corps"
  | "modeleMetaNom"
  | "modeleMetaLangue"
>;

/** Ce qui empêcherait l’envoi : les refus du moteur, dits avant. Vide : rien ne bloque. */
export function blocages(
  brouillon: Brouillon,
  canaux: CanauxPossibles,
  destinataires: number,
): string[] {
  const { canal, modeWhatsApp, categorie, objet, corps } = brouillon;
  const dits: string[] = [];
  const passages = passagesACompleter(`${objet ?? ""}\n${corps}`);
  if (passages.length > 0) dits.push(phrasePassages(passages));
  if (canal === "EMAIL" && !canaux.courriel) dits.push(MESSAGES_CAMPAGNE.SMTP_NON_CONFIGURE);
  if (canal === "WHATSAPP" && modeWhatsApp === "API") {
    if (!canaux.whatsappAutomatique) dits.push(MESSAGES_CAMPAGNE.WHATSAPP_API_INDISPONIBLE);
    if (!brouillon.modeleMetaNom || !brouillon.modeleMetaLangue) {
      dits.push(MESSAGES_CAMPAGNE.MODELE_META_MANQUANT);
    }
    if (categorie === "INFORMATION" && !/\{\{\s*lienDesabonnement\s*\}\}/.test(corps)) {
      dits.push(MESSAGES_CAMPAGNE.LIEN_DESABONNEMENT_META);
    }
  }
  if (categorie === "INFORMATION" && !canaux.desabonnement) {
    dits.push(
      "Le lien de désabonnement ne peut pas être créé : l’adresse publique du site ou son secret n’est pas configuré.",
    );
  }
  if (destinataires === 0) dits.push(MESSAGES_CAMPAGNE.AUCUN_DESTINATAIRE);
  return dits;
}

/** Envoi récent au même contenu et à la même cible. */
export interface Jumeau {
  id: string;
  /** Lancement, ou date prévue d’un envoi planifié. */
  le: Date;
  planifie: boolean;
}

export interface Controle {
  audience: ApercuAudience;
  /** `null` : personne à qui montrer le message. */
  apercu: ApercuMessage | null;
  jumeau: Jumeau | null;
  empreinte: string;
}

export interface Verification {
  campagne: DetailCampagne;
  bloquants: string[];
  /** `null` si le texte est refusé (voir `bloquants`) ou si ce n’est plus un brouillon à gérer. */
  controle: Controle | null;
}

const contenu = ({ categorie, cible, objet, corps }: DetailCampagne) => [
  categorie,
  cible,
  objet,
  corps,
];

/**
 * Tout ce que l’auteur a sous les yeux en confirmant : cible, texte, nombres, premiers
 * destinataires et envoi identique signalé.
 */
function empreinteDe(
  campagne: DetailCampagne,
  audience: ApercuAudience,
  jumeau: Jumeau | null,
): string {
  const { id, canal, modeWhatsApp, modeleMetaNom, modeleMetaLangue } = campagne;
  return createHash("sha256")
    .update(
      JSON.stringify([
        id,
        [canal, modeWhatsApp, modeleMetaNom, modeleMetaLangue],
        contenu(campagne),
        [audience.nombreDestinataires, audience.nombreEcartes, audience.ecartesParMotif],
        audience.echantillon.map(({ cle }) => cle),
        jumeau?.id ?? null,
      ]),
    )
    .digest("base64url");
}

const JOUR_MS = 24 * 3_600_000;

/**
 * Le même message, déjà lancé depuis moins d’un jour ou planifié : un retour arrière puis un
 * nouvel enregistrement en créent un second brouillon, qu’il faut signaler avant de l’envoyer.
 */
async function trouverJumeau(campagne: DetailCampagne): Promise<Jumeau | null> {
  const { id, canal, typeCible, nom } = campagne;
  const recentes = await listerCampagnes({ canal, typeCible });
  if (!recentes.ok) return null;
  for (const autre of recentes.elements) {
    const planifie = autre.statut === "PLANIFIEE";
    const le = planifie ? autre.planifieeLe : autre.lanceeLe;
    if (autre.id === id || autre.nom !== nom || autre.statut === "ANNULEE" || !le) continue;
    if (!planifie && Date.now() - le.getTime() > JOUR_MS) continue;
    const lue = await lireCampagne(autre.id);
    if (lue.ok && JSON.stringify(contenu(lue.campagne)) === JSON.stringify(contenu(campagne))) {
      return { id: autre.id, le, planifie };
    }
  }
  return null;
}

export async function verifier(campagneId: string): Promise<Resultat<Verification>> {
  const lue = await lireCampagne(campagneId);
  if (!lue.ok) return lue;
  const { campagne } = lue;
  if (campagne.statut !== "BROUILLON" || !campagne.droits.gerer) {
    return { ok: true, campagne, bloquants: [], controle: null };
  }

  const { cible, canal, categorie, corps } = campagne;
  const message = { cible, canal, categorie, objet: campagne.objet ?? undefined, corps };
  const audience = await apercuAudience(message);
  if (!audience.ok) {
    // Texte ou objet refusé : le dire à côté du brouillon, avec de quoi le corriger.
    if (audience.erreurs._global) return audience;
    return {
      ok: true,
      campagne,
      bloquants: [...new Set(Object.values(audience.erreurs).flat())],
      controle: null,
    };
  }
  const [apercu, jumeau] = await Promise.all([
    audience.nombreDestinataires > 0 ? apercuMessage(message) : null,
    trouverJumeau(campagne),
  ]);
  return {
    ok: true,
    campagne,
    bloquants: blocages(campagne, canauxPossibles(), audience.nombreDestinataires),
    controle: {
      audience,
      apercu: apercu?.ok ? apercu : null,
      jumeau,
      empreinte: empreinteDe(campagne, audience, jumeau),
    },
  };
}
