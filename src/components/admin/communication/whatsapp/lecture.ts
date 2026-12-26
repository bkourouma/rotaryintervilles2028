// Lectures de l’écran d’envoi WhatsApp. Un seul lien est préparé : celui de la personne
// affichée. Il part dans la page, jamais dans une adresse du site ni dans un journal.
import {
  lireCampagne,
  listerDestinatairesCampagne,
} from "@/server/communication/actions/campagnes";
import { produireLienWhatsApp } from "@/server/communication/actions/envois";
import type { DetailCampagne, LigneDestinataire } from "@/server/communication/campagnes/lectures";
import type { StatutDestinataire } from "@/server/communication/constantes";
import type { Profil } from "@/server/communication/droits";
import { profilConnecte } from "@/server/projet/profil";
import type { Resultat } from "@/server/types";

import { exigerResultat, sessionRefusee } from "../../garde";
import { lireOuRefuser } from "../../projet/socle/lecture";
import { adresseEcran, etatFerme, raisonSortie, reprendreApres, suivanteDans } from "./file";
import type { EtatFerme } from "./file";

const PAR_LECTURE = 100;

/** Toutes les lignes d’un statut (ou de la campagne), dans l’ordre du moteur. */
async function lireLignes(
  campagneId: string,
  statut?: StatutDestinataire,
): Promise<Resultat<{ lignes: LigneDestinataire[] }>> {
  // Par identifiant : une ligne qui change de page entre deux lectures ne compte qu’une fois.
  const lignes = new Map<string, LigneDestinataire>();
  for (let page = 1; ; page += 1) {
    const lue = await listerDestinatairesCampagne({
      campagneId,
      statut,
      page,
      parPage: PAR_LECTURE,
    });
    if (!lue.ok) return lue;
    for (const ligne of lue.elements) lignes.set(ligne.id, ligne);
    if (page >= lue.pages) return { ok: true, lignes: [...lignes.values()] };
  }
}

/** Personnes encore à qui écrire. */
export const lireFile = (campagneId: string) => lireLignes(campagneId, "A_ENVOYER");

/** Nom d’une ligne marquée, ou `null` si elle ne l’est pas ou n’est pas lisible par ce compte. */
export async function lireNomMarque(campagneId: string, id: string): Promise<string | null> {
  const lue = await lireLignes(campagneId, "MARQUE_ENVOYE");
  return lue.ok ? (lue.lignes.find((ligne) => ligne.id === id)?.nomAffiche ?? null) : null;
}

export type Courante =
  /** Lien prêt. `preparation` : l’instant où il l’a été. */
  | { etat: "prete"; ligne: LigneDestinataire; lien: string; preparation: number }
  /** Toujours à envoyer, mais le lien n’a pas pu être préparé. */
  | { etat: "bloquee"; ligne: LigneDestinataire; message: string }
  /** Sortie de la file : écartée à l’instant, ou déjà traitée. */
  | { etat: "sortie"; ligne: LigneDestinataire; message: string };

export type Ecran =
  | { vue: "reservee" }
  | { vue: "introuvable" }
  | { vue: "fermee"; campagne: DetailCampagne; ferme: EtatFerme }
  | { vue: "redirection"; vers: string }
  | {
      vue: "file";
      campagne: DetailCampagne;
      file: LigneDestinataire[];
      courante: Courante;
      suivante: string | null;
      /** Peut signaler un numéro injoignable : la règle du moteur, qui la revérifie. */
      signalable?: boolean;
    };

async function lireDetail(campagneId: string): Promise<DetailCampagne> {
  return exigerResultat(await lireCampagne(campagneId)).campagne;
}

/**
 * Tout l’écran, pour la personne demandée. Préparer le lien vérifie aussi que le message peut
 * encore partir : une personne écartée à ce moment sort de la file, avec le message du moteur.
 */
export async function lireEcran(campagneId: string, personne?: string): Promise<Ecran> {
  const detail = await lireCampagne(campagneId);
  // Identifiant mal formé : même réponse qu’une campagne absente.
  if (!detail.ok && detail.erreurs.campagneId) return { vue: "introuvable" };
  const lu = lireOuRefuser(detail);
  if (lu.acces === "refuse") return { vue: "reservee" };
  if (lu.acces === "introuvable") return { vue: "introuvable" };
  const { campagne } = lu.donnees;
  // Avant toute lecture des destinataires : ni nom ni numéro à qui ne gère pas l’envoi.
  if (!campagne.droits.gerer) return { vue: "reservee" };
  const ferme = etatFerme(campagne);
  if (ferme) return { vue: "fermee", campagne, ferme };

  const { lignes: file } = exigerResultat(await lireFile(campagneId));
  const ligne = file.find(({ id }) => id === personne);
  if (!ligne) {
    const { lignes: toutes } = exigerResultat(await lireLignes(campagneId));
    const sortie = toutes.find(({ id }) => id === personne);
    if (sortie) return montrerSortie(campagne, sortie, raisonSortie(sortie), toutes);
    if (file.length > 0) {
      return { vue: "redirection", vers: adresseEcran(campagneId, { personne: file[0].id }) };
    }
    // Terminée entre les deux lectures.
    const relue = await lireDetail(campagneId);
    return { vue: "fermee", campagne: relue, ferme: etatFerme(relue) ?? RIEN_A_ENVOYER };
  }

  const produit = await produireLienWhatsApp(ligne.id);
  if (produit.ok) {
    return {
      vue: "file",
      campagne,
      file,
      courante: { etat: "prete", ligne, lien: produit.lien, preparation: Date.now() },
      suivante: suivanteDans(file, ligne.id),
      signalable: await peutSignaler(campagne),
    };
  }
  if (sessionRefusee(produit)) return exigerResultat(produit);

  // Refus : la ligne a pu sortir de la file, et l’envoi se terminer avec elle.
  const message = Object.values(produit.erreurs).flat().join(" ");
  const relue = await lireDetail(campagneId);
  const { lignes: toutes } = exigerResultat(await lireLignes(campagneId));
  const apres = toutes.find(({ id }) => id === ligne.id) ?? ligne;
  if (apres.statut !== "A_ENVOYER") {
    // Marquée par un autre membre à l’instant : le dire vaut mieux que « plus à envoyer ».
    const raison = apres.statut === "ECARTE" ? message : raisonSortie(apres);
    return montrerSortie(relue, apres, raison, toutes);
  }
  return {
    vue: "file",
    campagne: relue,
    file: toutes.filter(({ statut }) => statut === "A_ENVOYER"),
    courante: { etat: "bloquee", ligne: apres, message },
    suivante: suivanteDans(file, ligne.id),
  };
}

/** Administrateur, habilité ou auteur ; le droit de gérer l’envoi est déjà vérifié. */
async function peutSignaler({ auteur }: DetailCampagne): Promise<boolean> {
  const profil: Profil | null = await profilConnecte();
  return (
    profil !== null &&
    (profil.role === "ADMINISTRATEUR" || profil.communication === true || profil.id === auteur.id)
  );
}

const RIEN_A_ENVOYER: EtatFerme = {
  titre: "Rien à envoyer",
  texte: "Aucun message de cet envoi n’attend dans la file.",
};

function montrerSortie(
  campagne: DetailCampagne,
  ligne: LigneDestinataire,
  message: string,
  toutes: LigneDestinataire[],
): Ecran {
  return {
    vue: "file",
    campagne,
    file: toutes.filter(({ statut }) => statut === "A_ENVOYER"),
    courante: { etat: "sortie", ligne, message },
    suivante: reprendreApres(toutes, ligne.id),
  };
}
