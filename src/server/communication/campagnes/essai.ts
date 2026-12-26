// Envoi d'essai, à soi-même UNIQUEMENT. Rien n'est enregistré dans les lignes d'envoi et
// les valeurs des variables sont des exemples.
import { obtenirMailer } from "@/server/courriels";
import { db } from "@/server/db";
import { ErreurMetier } from "@/server/inscriptions/executer";
import { journaliser } from "@/server/journal";

import type { Profil } from "../droits";
import { rendreMessage } from "../modeles/rendu";
import type { VariablesDestinataire } from "../types";
import { obtenirWhatsApp } from "../whatsapp";
import { lienWhatsApp } from "../whatsapp/lien";
import { verifierCanal, verifierVariables } from "./figer";
import { campagneGeree } from "./lancement";
import { MESSAGES_CAMPAGNE } from "./messages";

export const ESSAIS_MAX = 5;
export const FENETRE_ESSAIS_MS = 10 * 60_000;

// En mémoire, comme les autres limites de débit du site.
const essais = new Map<string, number[]>();

function limiter(compteId: string): void {
  const maintenant = Date.now();
  const recents = (essais.get(compteId) ?? []).filter((d) => d > maintenant - FENETRE_ESSAIS_MS);
  if (recents.length >= ESSAIS_MAX) throw new ErreurMetier(MESSAGES_CAMPAGNE.TROP_D_ESSAIS);
  essais.set(compteId, [...recents, maintenant]);
}

/** Réservé aux tests. */
export function reinitialiserDebitEssais(): void {
  essais.clear();
}

export interface Essai {
  /** WhatsApp par lien : lien vers son propre numéro. `null` : le message a été envoyé. */
  lien: string | null;
}

export async function envoyerEssai(campagneId: string, profil: Profil): Promise<Essai> {
  const campagne = await campagneGeree(campagneId, profil);
  verifierVariables(campagne);
  verifierCanal(campagne);
  limiter(profil.id);

  const site = process.env.APP_URL?.trim().replace(/\/+$/, "") ?? "";
  const exemple: VariablesDestinataire = {
    prenom: "Prénom",
    nom: "Exemple",
    reference: "REF-EXEMPLE",
    formule: "Formule d'exemple",
    montantDu: "0 FCFA",
    statutPaiement: "En attente",
    club: "Club d'exemple",
    lienSuivi: `${site}/inscription/suivi`,
  };
  const rendu = rendreMessage(campagne, exemple, {
    canal: campagne.canal,
    categorie: campagne.categorie,
    // Sans jeton : un essai ne désabonne personne.
    lienDesabonnement: `${site}/desabonnement`,
  });
  if (!rendu.ok) throw new ErreurMetier(MESSAGES_CAMPAGNE.ESSAI_DONNEE_MANQUANTE);

  let envoi: () => Promise<unknown>;
  if (campagne.canal === "EMAIL") {
    const { email } = await db.compteComite.findUniqueOrThrow({
      where: { id: profil.id },
      select: { email: true },
    });
    envoi = () =>
      obtenirMailer().envoyer({
        type: "campagne",
        a: email,
        sujet: `[Essai] ${rendu.objet ?? ""}`,
        texte: rendu.texte,
      });
  } else {
    const fiche = await db.profilComite.findUnique({
      where: { compteId: profil.id },
      select: { whatsapp: true, telephone: true },
    });
    const numero = fiche?.whatsapp || fiche?.telephone;
    if (!numero) throw new ErreurMetier(MESSAGES_CAMPAGNE.NUMERO_ESSAI_MANQUANT);
    if (campagne.modeWhatsApp === "LIEN") {
      return { lien: lienWhatsApp(numero, rendu.texte) };
    }
    envoi = () =>
      obtenirWhatsApp()!.envoyerModele({
        destinataire: numero,
        modele: campagne.modeleMetaNom!,
        langue: campagne.modeleMetaLangue!,
        parametres: rendu.parametres,
      });
  }

  // Journalisé avant l'envoi : pas d'essai sans trace.
  await journaliser({ acteur: profil.id, action: "CAMPAGNE_ESSAI", cible: campagneId });
  try {
    await envoi();
  } catch {
    throw new ErreurMetier(MESSAGES_CAMPAGNE.ESSAI_ECHEC);
  }
  return { lien: null };
}
