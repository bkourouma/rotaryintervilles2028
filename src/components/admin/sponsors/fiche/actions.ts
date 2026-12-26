"use server";

// Actions de la fiche d’une entreprise. Le moteur vérifie la session et l’habilitation à
// chaque fois : rien ne repose sur les boutons montrés.
import { redirect } from "next/navigation";

import { annoncer, conclure } from "@/components/admin/conclure";
import type { EtatFormulaire } from "@/components/admin/etatFormulaire";
import { apostrophes } from "@/components/admin/format";
import { sessionRefusee } from "@/components/admin/garde";
import { CONNEXION_EXPIREE } from "@/components/admin/url";
import {
  changerMasquageSponsor,
  retirerLogoSponsor,
} from "@/server/sponsors/actions/affichage";
import {
  annulerVersement,
  definirEngagementSponsor,
  lireEngagementSponsor,
  modifierVersement,
  planifierVersement,
  saisirReceptionVersement,
  supprimerEngagementSponsor,
  supprimerVersement,
  validerVersement,
} from "@/server/sponsors/actions/engagements";
import { lireEntreprise, modifierEntreprise } from "@/server/sponsors/actions/entreprises";
import type { EtatVersement } from "@/server/sponsors/engagements/totaux";
import type { Resultat } from "@/server/types";

import { CHEMIN_ENTREPRISES, lienEntreprise } from "../chemins";
import { FAITS_FICHE } from "./faits";
import { empreinteVersement, estIdentifiant, estVisible } from "./logique";

const texte = (formulaire: FormData, nom: string) => {
  const valeur = formulaire.get(nom);
  return typeof valeur === "string" ? valeur : "";
};
const saisies = <Nom extends string>(formulaire: FormData, noms: readonly Nom[]) =>
  Object.fromEntries(noms.map((nom) => [nom, texte(formulaire, nom)])) as Record<Nom, string>;

/** Page d’arrivée ; la liste si l’identifiant est fantaisiste. */
const fiche = (id: string) => (estIdentifiant(id) ? lienEntreprise(id) : CHEMIN_ENTREPRISES);

/**
 * Refus sans champ à corriger : la fiche est relue avec l’état du moment (un autre compte a pu
 * agir entre-temps) et le message s’affiche en tête, avec ou sans JavaScript.
 */
async function refuser(entrepriseId: string, resultat: Resultat): Promise<never> {
  if (sessionRefusee(resultat)) redirect(CONNEXION_EXPIREE);
  const messages = resultat.ok ? [] : Object.values(resultat.erreurs).flat();
  return annoncer(
    fiche(entrepriseId),
    FAITS_FICHE["action-refusee"](messages.map(apostrophes).join(" ")),
  );
}

/** Vrai si le refus se corrige dans le formulaire affiché. */
const corrigeable = (resultat: Resultat, champs: readonly string[]) =>
  !resultat.ok && champs.some((champ) => resultat.erreurs[champ]);

// --- Identité et logo ---

const CHAMPS_IDENTITE = [
  "raisonSociale",
  "nomPublic",
  "secteur",
  "siteWeb",
  "adresse",
  "notes",
  "origine",
  "porteurId",
] as const;

export async function enregistrerIdentite(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const entrepriseId = texte(formulaire, "entrepriseId");
  const resultat = await modifierEntreprise({
    entrepriseId,
    ...saisies(formulaire, CHAMPS_IDENTITE),
  });
  return conclure(resultat, formulaire, FAITS_FICHE["identite-enregistree"], {
    conserver: CHAMPS_IDENTITE,
    destination: fiche(entrepriseId),
  });
}

/** Après un envoi avec JavaScript : relit l’entreprise, puis annonce. */
export async function confirmerLogo(entrepriseId: string): Promise<void> {
  const lue = await lireEntreprise(entrepriseId);
  if (!lue.ok) return refuser(entrepriseId, lue);
  await annoncer(
    fiche(entrepriseId),
    lue.entreprise.aUnLogo
      ? FAITS_FICHE["logo-envoye"](estVisible(lue.entreprise))
      : FAITS_FICHE["logo-refuse"]("Aucun logo n’est enregistré. Recommencez l’envoi."),
  );
}

export async function retirerLeLogo(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const entrepriseId = texte(formulaire, "entrepriseId");
  const resultat = await retirerLogoSponsor(entrepriseId);
  if (!resultat.ok) return refuser(entrepriseId, resultat);
  return annoncer(fiche(entrepriseId), FAITS_FICHE["logo-retire"]);
}

// --- Affichage public ---

const MASQUAGE: Readonly<Record<string, boolean>> = { oui: true, non: false };

export async function changerAffichage(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const entrepriseId = texte(formulaire, "entrepriseId");
  // Toute autre valeur reste indéfinie : le moteur la refuse, rien n’est remis en ligne.
  const masquee = MASQUAGE[texte(formulaire, "masquee")];
  const resultat = await changerMasquageSponsor({ entrepriseId, masquee });
  if (!resultat.ok) return refuser(entrepriseId, resultat);
  if (masquee) return annoncer(fiche(entrepriseId), FAITS_FICHE["affichage-retire"]);
  const lue = await lireEntreprise(entrepriseId);
  return annoncer(
    fiche(entrepriseId),
    FAITS_FICHE["affichage-remis"](lue.ok && estVisible(lue.entreprise)),
  );
}

// --- Engagement ---

const CHAMPS_ENGAGEMENT = [
  "format",
  "libelleAutre",
  "nature",
  "montantPromisFcfa",
  "description",
  "valeurEstimeeFcfa",
] as const;

export async function enregistrerEngagement(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const entrepriseId = texte(formulaire, "entrepriseId");
  const saisie = saisies(formulaire, CHAMPS_ENGAGEMENT);
  // Un champ masqué par le choix du format ou de la nature n’est pas envoyé : une erreur
  // sur ce champ ne se verrait pas.
  const enNature = saisie.nature === "EN_NATURE";
  const resultat = await definirEngagementSponsor({
    entrepriseId,
    format: saisie.format,
    nature: saisie.nature,
    ...(saisie.format === "AUTRE" ? { libelleAutre: saisie.libelleAutre } : {}),
    ...(enNature
      ? { description: saisie.description, valeurEstimeeFcfa: saisie.valeurEstimeeFcfa }
      : { montantPromisFcfa: saisie.montantPromisFcfa }),
  });
  return conclure(resultat, formulaire, FAITS_FICHE["engagement-enregistre"], {
    conserver: CHAMPS_ENGAGEMENT,
    destination: fiche(entrepriseId),
  });
}

export async function supprimerLEngagement(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const entrepriseId = texte(formulaire, "entrepriseId");
  const resultat = await supprimerEngagementSponsor(entrepriseId);
  if (!resultat.ok) return refuser(entrepriseId, resultat);
  return annoncer(fiche(entrepriseId), FAITS_FICHE["engagement-supprime"]);
}

// --- Échéancier et réceptions ---

const CHAMPS_ECHEANCE = ["montantAttenduFcfa", "datePrevue"] as const;
const CHAMPS_RECEPTION = ["montantRecuFcfa", "dateReception", "moyen"] as const;

export async function planifierUnVersement(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const entrepriseId = texte(formulaire, "entrepriseId");
  const resultat = await planifierVersement({
    entrepriseId,
    ...saisies(formulaire, CHAMPS_ECHEANCE),
  });
  if (!resultat.ok && !corrigeable(resultat, CHAMPS_ECHEANCE)) {
    return refuser(entrepriseId, resultat);
  }
  return conclure(resultat, formulaire, FAITS_FICHE["versement-planifie"], {
    conserver: CHAMPS_ECHEANCE,
    destination: fiche(entrepriseId),
  });
}

export async function modifierLEcheance(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const entrepriseId = texte(formulaire, "entrepriseId");
  const resultat = await modifierVersement({
    id: texte(formulaire, "versementId"),
    ...saisies(formulaire, CHAMPS_ECHEANCE),
  });
  if (!resultat.ok && !corrigeable(resultat, CHAMPS_ECHEANCE)) {
    return refuser(entrepriseId, resultat);
  }
  return conclure(resultat, formulaire, FAITS_FICHE["versement-modifie"], {
    conserver: CHAMPS_ECHEANCE,
    destination: fiche(entrepriseId),
  });
}

export async function supprimerLeVersement(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const entrepriseId = texte(formulaire, "entrepriseId");
  const resultat = await supprimerVersement(texte(formulaire, "versementId"));
  if (!resultat.ok) return refuser(entrepriseId, resultat);
  return annoncer(fiche(entrepriseId), FAITS_FICHE["versement-supprime"]);
}

export async function saisirLaReception(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const entrepriseId = texte(formulaire, "entrepriseId");
  const id = texte(formulaire, "versementId");
  // `documentId` n’est jamais envoyé : une valeur vide effacerait la référence en place.
  const resultat = await saisirReceptionVersement({
    id,
    ...saisies(formulaire, CHAMPS_RECEPTION),
  });
  if (!resultat.ok && !corrigeable(resultat, CHAMPS_RECEPTION)) {
    return refuser(entrepriseId, resultat);
  }
  const suivi = resultat.ok ? await lireEngagementSponsor(entrepriseId) : null;
  const justifie =
    suivi?.ok === true &&
    suivi.versements.some((v) => v.id === id && v.justificatifs.length > 0);
  return conclure(resultat, formulaire, FAITS_FICHE["reception-enregistree"](justifie), {
    conserver: CHAMPS_RECEPTION,
    destination: fiche(entrepriseId),
  });
}

/**
 * Arrête l’action si le versement n’est plus celui que le compte a lu. Dans un état `clos`,
 * le moteur refuse l’action et en donne la raison exacte.
 */
async function exigerInchange(
  entrepriseId: string,
  versementId: string,
  formulaire: FormData,
  clos: readonly EtatVersement[],
): Promise<void> {
  const suivi = await lireEngagementSponsor(entrepriseId);
  if (!suivi.ok) return refuser(entrepriseId, suivi);
  const versement = suivi.versements.find(({ id }) => id === versementId);
  if (versement && clos.includes(versement.etat)) return;
  if (!versement || empreinteVersement(versement) !== texte(formulaire, "empreinte")) {
    await annoncer(fiche(entrepriseId), FAITS_FICHE["versement-change"]);
  }
}

export async function validerLeVersement(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const entrepriseId = texte(formulaire, "entrepriseId");
  const id = texte(formulaire, "versementId");
  await exigerInchange(entrepriseId, id, formulaire, ["VALIDE", "ANNULE"]);
  const resultat = await validerVersement(id);
  if (!resultat.ok) return refuser(entrepriseId, resultat);
  return annoncer(fiche(entrepriseId), FAITS_FICHE["versement-valide"]);
}

export async function annulerLeVersement(
  _: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const entrepriseId = texte(formulaire, "entrepriseId");
  const id = texte(formulaire, "versementId");
  await exigerInchange(entrepriseId, id, formulaire, ["ANNULE"]);
  const resultat = await annulerVersement({ id, motif: texte(formulaire, "motif") });
  if (!resultat.ok && !corrigeable(resultat, ["motif"])) return refuser(entrepriseId, resultat);
  return conclure(resultat, formulaire, FAITS_FICHE["versement-annule"], {
    conserver: ["motif"],
    destination: fiche(entrepriseId),
  });
}
