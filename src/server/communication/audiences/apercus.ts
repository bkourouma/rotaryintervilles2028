// Aperçus avant envoi : rien n'est écrit, aucun contact de désabonnement n'est créé.
import type { z } from "zod";

import { ErreurMetier } from "@/server/inscriptions/executer";
import { exiger } from "@/server/projet/droits";

import { empreinteEnvoi } from "../campagnes/empreinte";
import { MOTIFS_ECART, type MotifEcart } from "../constantes";
import { cibleDroits, peutEcrire, type Profil } from "../droits";
import { rendreMessage, variablesUtilisees, type RenduMessage } from "../modeles/rendu";
import type { DestinataireCalcule, OptionsAudience } from "../types";
import { calculerAudience } from "./index";
import type { apercuAudienceSchema, apercuMessageSchema } from "./schemas";

/** Tient la place du vrai lien, propre à chaque destinataire. */
export const LIEN_DESABONNEMENT_FACTICE = "[aperçu\u00A0: lien de désabonnement factice]";

const TAILLE_ECHANTILLON = 100;

export interface ApercuAudience {
  nombreDestinataires: number;
  nombreEcartes: number;
  ecartesParMotif: Record<MotifEcart, number>;
  /** Les premiers destinataires, pour choisir celui de l'aperçu du message. */
  echantillon: { cle: string; nomAffiche: string }[];
  /**
   * À rendre à `lancerCampagne` : il refuse si le texte ou les destinataires ont changé.
   * Absente sans `corps`.
   */
  empreinte?: string;
}

export interface ApercuMessage {
  destinataire: { cle: string; nomAffiche: string };
  rendu: RenduMessage;
}

function rendre(
  contenu: { objet?: string; corps: string },
  destinataire: DestinataireCalcule,
  options: OptionsAudience,
): RenduMessage {
  return rendreMessage(
    { objet: contenu.objet ?? null, corps: contenu.corps },
    destinataire.variables,
    {
      ...options,
      lienDesabonnement: LIEN_DESABONNEMENT_FACTICE,
    },
  );
}

export async function apercuAudience(
  { cible, canal, categorie, objet, corps }: z.output<typeof apercuAudienceSchema>,
  profil: Profil,
): Promise<ApercuAudience> {
  exiger(peutEcrire(profil, cibleDroits(cible)));
  const options = { canal, categorie };
  const { destinataires, ecartes } = await calculerAudience(cible, {
    ...options,
    requises: corps === undefined ? undefined : variablesUtilisees({ objet: objet ?? null, corps }),
  });
  const ecartesParMotif = Object.fromEntries(MOTIFS_ECART.map((m) => [m, 0])) as Record<
    MotifEcart,
    number
  >;
  for (const { motif } of ecartes) ecartesParMotif[motif] += 1;
  const retenus =
    corps === undefined
      ? destinataires
      : destinataires.filter((d) => rendre({ objet, corps }, d, options).ok);
  ecartesParMotif.DONNEE_MANQUANTE += destinataires.length - retenus.length;
  return {
    nombreDestinataires: retenus.length,
    nombreEcartes: ecartes.length + destinataires.length - retenus.length,
    ecartesParMotif,
    echantillon: retenus
      .slice(0, TAILLE_ECHANTILLON)
      .map(({ cle, nomAffiche }) => ({ cle, nomAffiche })),
    ...(corps !== undefined && {
      empreinte: empreinteEnvoi(
        { canal, categorie, objet: objet ?? null, corps },
        retenus.map((d) => d.cle),
      ),
    }),
  };
}

export async function apercuMessage(
  { cible, canal, categorie, objet, corps, destinataire }: z.output<typeof apercuMessageSchema>,
  profil: Profil,
): Promise<ApercuMessage> {
  exiger(peutEcrire(profil, cibleDroits(cible)));
  const options = { canal, categorie };
  const chercher = async (requises?: OptionsAudience["requises"]) => {
    const { destinataires } = await calculerAudience(cible, { ...options, requises });
    return destinataire
      ? destinataires.find((d) => d.cle === destinataire)
      : destinataires[0];
  };
  // Comme à l'envoi ; à défaut, une personne à qui une variable manque : le rendu le dit.
  const choisi =
    (await chercher(variablesUtilisees({ objet: objet ?? null, corps }))) ?? (await chercher());
  if (!choisi) {
    throw new ErreurMetier(
      destinataire
        ? "Ce destinataire ne fait pas partie de l’audience."
        : "Cette audience n’a aucun destinataire.",
      "destinataire",
    );
  }
  return {
    destinataire: { cle: choisi.cle, nomAffiche: choisi.nomAffiche },
    rendu: rendre({ objet, corps }, choisi, options),
  };
}
