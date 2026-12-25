"use server";

// Points d’entrée publics : le FormData est réduit aux champs attendus, puis validé par les
// actions de `src/server/actions/messages.ts`.
import { envoyerDemandePartenariat, envoyerMessageContact } from "@/server/actions/messages";
import type { Resultat } from "@/server/types";

import { creerAntiDoublon } from "./antiDoublon";
import { CHAMPS_CONTACT, CHAMPS_PARTENARIAT, lireChamps } from "./conversion";
import type { EtatFormulaire } from "./etat";

const unique = creerAntiDoublon();

async function traiter(
  formulaire: string,
  champs: readonly string[],
  action: (entree: unknown) => Promise<Resultat>,
  precedent: EtatFormulaire,
  donnees: FormData,
): Promise<EtatFormulaire> {
  const entree = lireChamps(donnees, champs);
  const resultat = await unique(formulaire, entree, () => action(entree));
  // `precedent` vient du navigateur : son compteur n’est pas tenu pour fiable.
  const essai = (Number(precedent?.essai) || 0) + 1;
  return resultat.ok
    ? { statut: "succes", erreurs: {}, valeurs: {}, essai }
    : { statut: "erreur", erreurs: resultat.erreurs, valeurs: entree, essai };
}

export async function envoyerContact(
  precedent: EtatFormulaire,
  donnees: FormData,
): Promise<EtatFormulaire> {
  return traiter("contact", CHAMPS_CONTACT, envoyerMessageContact, precedent, donnees);
}

export async function envoyerPartenariat(
  precedent: EtatFormulaire,
  donnees: FormData,
): Promise<EtatFormulaire> {
  return traiter("partenariat", CHAMPS_PARTENARIAT, envoyerDemandePartenariat, precedent, donnees);
}
