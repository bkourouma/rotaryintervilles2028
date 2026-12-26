// Contrôles avant envoi et figeage de l'audience. Aucun appel réseau.
import type { Prisma } from "@/generated/prisma/client";
import { mailerConsole, obtenirMailer } from "@/server/courriels";
import { ErreurMetier } from "@/server/inscriptions/executer";

import { calculerAudience } from "../audiences";
import type { CanalMessage, ModeWhatsApp } from "../constantes";
import { variablesInconnues, variablesUtilisees } from "../modeles/rendu";
import { cibleAudienceSchema } from "../validation/audiences";
import { obtenirWhatsApp } from "../whatsapp";
import { empreinteEnvoi } from "./empreinte";
import { MESSAGES_CAMPAGNE } from "./messages";
import { preparerMessage, type ContenuCampagne } from "./rendu";

export interface CampagneAFiger extends ContenuCampagne {
  id: string;
  modeWhatsApp: ModeWhatsApp | null;
  modeleMetaNom: string | null;
  modeleMetaLangue: string | null;
  filtres: Prisma.JsonValue;
}

/** En production sans SMTP, le transport console ne doit pas faire croire à un envoi. */
export function courrielPossible(): boolean {
  return !(process.env.NODE_ENV === "production" && obtenirMailer() === mailerConsole);
}

export function verifierCanal(campagne: {
  canal: CanalMessage;
  modeWhatsApp: ModeWhatsApp | null;
  modeleMetaNom: string | null;
  modeleMetaLangue: string | null;
}): void {
  if (campagne.canal === "EMAIL") {
    if (!courrielPossible()) throw new ErreurMetier(MESSAGES_CAMPAGNE.SMTP_NON_CONFIGURE);
  } else if (campagne.modeWhatsApp === "API") {
    if (!obtenirWhatsApp()) throw new ErreurMetier(MESSAGES_CAMPAGNE.WHATSAPP_API_INDISPONIBLE);
    if (!campagne.modeleMetaNom || !campagne.modeleMetaLangue) {
      throw new ErreurMetier(MESSAGES_CAMPAGNE.MODELE_META_MANQUANT, "modeleMetaNom");
    }
  }
}

export function verifierVariables({ objet, corps }: ContenuCampagne): void {
  const inconnues = variablesInconnues(`${objet ?? ""}\n${corps}`);
  if (inconnues.length > 0) {
    throw new ErreurMetier(
      MESSAGES_CAMPAGNE.VARIABLES_INCONNUES + inconnues.join(", ") + ".",
      "corps",
    );
  }
}

export function verifierContenu(campagne: CampagneAFiger): void {
  const texte = `${campagne.objet ?? ""}\n${campagne.corps}`
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
  if (/\[\s*a\s+completer/.test(texte)) {
    throw new ErreurMetier(MESSAGES_CAMPAGNE.A_COMPLETER, "corps");
  }
  verifierVariables(campagne);
  verifierCanal(campagne);
}

/** Lignes d'une campagne, calculées maintenant. Lève `ErreurMetier` s'il n'y a personne. */
export async function calculerLignes(
  campagne: CampagneAFiger,
  tx: Prisma.TransactionClient,
): Promise<{
  lignes: Prisma.DestinataireCampagneCreateManyInput[];
  destinataires: number;
  ecartes: number;
  /** Voir `empreinteEnvoi` : texte et clés des destinataires retenus. */
  empreinte: string;
}> {
  const { canal, categorie, modeWhatsApp, objet, corps } = campagne;
  const cible = cibleAudienceSchema.parse(campagne.filtres);
  const requises = variablesUtilisees({ objet, corps });
  const audience = await calculerAudience(cible, { canal, categorie, requises }, tx);

  const lignes = new Map<string, Prisma.DestinataireCampagneCreateManyInput>();
  const retenues: string[] = [];
  const statut = canal === "WHATSAPP" && modeWhatsApp === "LIEN" ? "A_ENVOYER" : "EN_ATTENTE";
  for (const destinataire of audience.destinataires) {
    const { cle, source, nomAffiche, email, telephone, variables } = destinataire;
    if (lignes.has(cle)) continue;
    const rendu = await preparerMessage(campagne, destinataire, tx);
    if (rendu.ok) retenues.push(cle);
    lignes.set(cle, {
      campagneId: campagne.id,
      cle,
      source,
      nomAffiche,
      email,
      telephone,
      variables,
      ...(rendu.ok ? { statut } : { statut: "ECARTE", motifEcart: "DONNEE_MANQUANTE" }),
    });
  }
  for (const { cle, nomAffiche, email, telephone, variables, motif } of audience.ecartes) {
    if (lignes.has(cle)) continue;
    lignes.set(cle, {
      campagneId: campagne.id,
      cle,
      source: cle,
      nomAffiche,
      email,
      telephone,
      variables,
      statut: "ECARTE",
      motifEcart: motif,
    });
  }
  const destinataires = retenues.length;
  if (destinataires === 0) throw new ErreurMetier(MESSAGES_CAMPAGNE.AUCUN_DESTINATAIRE);
  return {
    lignes: [...lignes.values()],
    destinataires,
    ecartes: lignes.size - destinataires,
    empreinte: empreinteEnvoi(campagne, retenues),
  };
}

/** Le figeage peut calculer un lien par destinataire : délai large. */
export const DELAI_FIGEAGE = { timeout: 60_000, maxWait: 30_000 };
