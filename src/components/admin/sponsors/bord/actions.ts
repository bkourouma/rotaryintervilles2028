"use server";

// Actions des demandes reçues et des réglages. Session, droits et validation : le moteur.
import { redirect } from "next/navigation";

import { annoncer, conclure } from "@/components/admin/conclure";
import type { EtatFormulaire } from "@/components/admin/etatFormulaire";
import { sessionRefusee } from "@/components/admin/garde";
import { CHEMIN_REGLAGES_SPONSORS, lienEntreprise } from "@/components/admin/sponsors/chemins";
import { CONNEXION_EXPIREE } from "@/components/admin/url";
import { lireAffichagePublic, ordonnerSponsors } from "@/server/sponsors/actions/affichage";
import { convertirDemandePartenariat } from "@/server/sponsors/actions/entreprises";
import { accorderSponsoring, retirerSponsoring } from "@/server/sponsors/actions/habilitations";
import { reglerObjectifSponsoring } from "@/server/sponsors/actions/tableau";

import { FAITS_BORD } from "./faits";
import { preparerOrdre, SENS } from "./logique";

export async function convertirDemande(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await convertirDemandePartenariat({
    demandeId: formulaire.get("demandeId"),
    entrepriseId: formulaire.get("entrepriseId") ?? undefined,
    porteurId: formulaire.get("porteurId") ?? undefined,
  });
  return conclure(
    resultat,
    formulaire,
    ({ entrepriseCreee }) =>
      FAITS_BORD[entrepriseCreee ? "demande-convertie" : "demande-rattachee"],
    {
      destination: ({ entrepriseId }) => lienEntreprise(entrepriseId),
      conserver: ["entrepriseId", "porteurId"],
    },
  );
}

export async function enregistrerObjectif(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await reglerObjectifSponsoring({
    objectifFcfa: formulaire.get("objectifFcfa"),
  });
  return conclure(
    resultat,
    formulaire,
    ({ objectifFcfa }) =>
      FAITS_BORD[objectifFcfa === null ? "objectif-retire" : "objectif-enregistre"],
    { conserver: ["objectifFcfa"] },
  );
}

export async function accorderHabilitation(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await accorderSponsoring(formulaire.get("compteId"));
  return conclure(resultat, formulaire, FAITS_BORD["habilitation-accordee"]);
}

export async function retirerHabilitation(
  _etat: EtatFormulaire,
  formulaire: FormData,
): Promise<EtatFormulaire> {
  const resultat = await retirerSponsoring(formulaire.get("compteId"));
  return conclure(resultat, formulaire, FAITS_BORD["habilitation-retiree"]);
}

/** Formulaire simple, utilisable sans JavaScript : le refus revient en annonce. */
export async function deplacerSponsor(formulaire: FormData): Promise<void> {
  const affichage = await lireAffichagePublic();
  if (sessionRefusee(affichage)) redirect(CONNEXION_EXPIREE);
  const sens = SENS.find((valeur) => valeur === formulaire.get("sens"));
  const ordre =
    affichage.ok && sens
      ? preparerOrdre(
          affichage.groupes,
          String(formulaire.get("entrepriseId")),
          sens,
          String(formulaire.get("vu")),
        )
      : null;
  if (ordre) {
    const resultat = await ordonnerSponsors({ entrepriseIds: ordre });
    if (sessionRefusee(resultat)) redirect(CONNEXION_EXPIREE);
    if (resultat.ok) await annoncer(CHEMIN_REGLAGES_SPONSORS, FAITS_BORD["ordre-enregistre"]);
  }
  await annoncer(CHEMIN_REGLAGES_SPONSORS, FAITS_BORD["ordre-refuse"]);
}
