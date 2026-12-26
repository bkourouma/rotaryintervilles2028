"use server";

// Soumissions du parcours « Nouveau message ». Chaque fonction exportée est un point d’entrée
// PUBLIC : session et droits sont contrôlés par les actions du moteur qu’elle appelle.
import { envoyerEssaiCampagne, lancerCampagne } from "@/server/communication/actions/envois";
import { MESSAGES_CAMPAGNE } from "@/server/communication/campagnes/messages";

import { annoncer, conclure } from "../../conclure";
import { neutraliser } from "../../format";
import { sessionRefusee } from "../../garde";
import type { EtatFormulaire } from "../../etatFormulaire";
import { CHEMINS } from "../commun/chemins";
import { lireMoment, parLien } from "./affichage";
import { ANCRE_ANNONCE, type EtatEssai, type EtatParcours } from "./etat";
import { plusUnBrouillon, texteDe, traiterEtape, versLaFiche } from "./etapes";
import { FAITS_NOUVEAU } from "./faits";
import { verifier } from "./verification";

/** Avance, recule ou recalcule. N’envoie jamais rien : au plus, enregistre un brouillon. */
export async function avancer(etat: EtatParcours, formulaire: FormData): Promise<EtatParcours> {
  return traiterEtape(Number(etat?.tour) || 0, formulaire);
}

/** Essai à soi-même. Par lien WhatsApp, il est rendu à l’écran : il ne passe par aucune adresse. */
export async function soumettreEssai(_: EtatEssai, formulaire: FormData): Promise<EtatEssai> {
  const campagneId = texteDe(formulaire, "campagneId");
  const resultat = await envoyerEssaiCampagne(campagneId);
  if (resultat.ok && resultat.lien) return { lien: resultat.lien };
  return conclure(resultat, formulaire, FAITS_NOUVEAU.essaiEnvoye, {
    destination: CHEMINS.reprendre(campagneId),
  });
}

/**
 * Second temps de la confirmation. Le moteur ne lance que si l’empreinte de l’aperçu affiché est
 * encore la sienne : même canal, même catégorie, même texte, mêmes destinataires.
 *
 * Un refus dû à des données changées ne revient pas au formulaire, qui serait périmé : la page
 * est relue (nombre, aperçu, empreinte, confirmation refermée) et annonce le refus, même quand
 * le nouvel état retire le formulaire.
 */
export async function soumettreLancement(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const campagneId = texteDe(formulaire, "campagneId");
  const planifie = texteDe(formulaire, "moment") === "planifie";
  const jour = texteDe(formulaire, "jour");
  const heure = texteDe(formulaire, "heure");
  const refuser = (erreurs: EtatFormulaire["erreurs"]): EtatFormulaire => ({
    erreurs,
    valeurs: { jour, heure },
  });

  const relire = (raisons: readonly string[]) =>
    annoncer(
      `${CHEMINS.reprendre(campagneId)}#${ANCRE_ANNONCE}`,
      FAITS_NOUVEAU.nonLance(raisons.map(neutraliser).join(" ")),
    );

  const verification = await verifier(campagneId);
  // Le succès n’est jamais annoncé ici : `conclure` ne sert qu’à rendre le refus.
  if (!verification.ok) return conclure(verification, formulaire, FAITS_NOUVEAU.dejaLance);
  const { campagne, bloquants, controle } = verification;
  if (campagne.statut !== "BROUILLON") return versLaFiche(campagneId);
  if (bloquants.length > 0) return relire(bloquants);
  if (!controle) return relire(["Votre compte ne permet pas d’envoyer ce message."]);

  // Hors empreinte du moteur : mode WhatsApp, modèle Meta et envoi identique signalé.
  if (controle.contexte !== texteDe(formulaire, "contexte")) {
    return relire([MESSAGES_CAMPAGNE.APERCU_PERIME]);
  }

  const quand = planifie ? lireMoment(jour, heure) : undefined;
  if (quand === null) return refuser({ jour: ["Indiquez un jour et une heure valides."] });
  if (quand && quand.getTime() <= Date.now()) {
    return refuser({ jour: ["Ce moment est déjà passé. Choisissez une date future."] });
  }

  const resultat = await lancerCampagne({
    campagneId,
    planifieeLe: quand,
    // Vide, le moteur ne contrôlerait rien : un formulaire sans empreinte est refusé.
    empreinte: texteDe(formulaire, "empreinte") || "absente",
  });
  if (!resultat.ok) {
    // Double envoi du formulaire : le premier a déjà lancé la campagne.
    if (await plusUnBrouillon(campagneId)) return versLaFiche(campagneId);
    if (sessionRefusee(resultat)) return conclure(resultat, formulaire, FAITS_NOUVEAU.dejaLance);
    const { planifieeLe, ...autres } = resultat.erreurs;
    // La date est une saisie à corriger ; le reste vient de données qui ont changé.
    if (planifieeLe) return refuser({ jour: planifieeLe });
    return relire(Object.values(autres).flat());
  }
  const { destinataires, ecartes } = resultat;
  if (quand) {
    return annoncer(CHEMINS.campagne(campagneId), FAITS_NOUVEAU.planifie(quand, destinataires));
  }
  return parLien(campagne)
    ? annoncer(CHEMINS.whatsapp(campagneId), FAITS_NOUVEAU.liensPrets(destinataires, ecartes))
    : annoncer(CHEMINS.campagne(campagneId), FAITS_NOUVEAU.lance(destinataires, ecartes));
}
