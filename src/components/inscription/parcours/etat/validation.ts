// Validation par étape : les schémas du serveur, filtrés par étape.
import { erreursZod, type Erreurs } from "@/server/types";
import { dossierSchema } from "@/server/validation/inscription";

import { versEntree } from "./envoi";
import { CHAMPS_IDENTITE, type Etape, type Saisie } from "./saisie";

export const MESSAGE_CONSENTEMENT =
  "Votre accord est nécessaire pour enregistrer l’inscription.";

const IDENTITE: readonly string[] = CHAMPS_IDENTITE;
const CHAMPS_ETAPE_2: readonly string[] = [...CHAMPS_IDENTITE, "qualite", "club", "fonctionClub"];

/** Clé du champ à l'écran pour une clé d'erreur du serveur. */
export function champAffiche(saisie: Saisie, cle: string): string {
  const [racine, a, b] = cle.split(".");
  if (racine === "payeur" && saisie.type !== "GROUPE") {
    return a ? `participants.0.${a}` : "participants.0.nom";
  }
  if (
    racine === "participants" &&
    a === "0" &&
    IDENTITE.includes(b) &&
    saisie.type === "GROUPE" &&
    saisie.payeurParticipe
  ) {
    return `payeur.${b}`;
  }
  return cle;
}

/** Étape qui porte une clé affichée. `_global` : au récapitulatif, lieu de l'envoi. */
export function etapeDeCle(cle: string): Etape {
  const [racine, , champ] = cle.split(".");
  if (racine === "type") return 1;
  if (racine === "payeur") return 2;
  if (racine === "participants") {
    if (!champ || CHAMPS_ETAPE_2.includes(champ)) return 2;
    return champ === "formule" ? 3 : 4;
  }
  return 5;
}

/** Erreurs rangées sous les clés des champs affichés, sans doublon de message. */
export function erreursAffichees(saisie: Saisie, erreurs: Erreurs): Erreurs {
  const resultat: Erreurs = {};
  for (const [cle, messages] of Object.entries(erreurs)) {
    const champ = champAffiche(saisie, cle);
    resultat[champ] = [...new Set([...(resultat[champ] ?? []), ...messages])];
  }
  return resultat;
}

/** Étapes 1 à 5 confondues, consentement compris. */
export function validerSaisie(saisie: Saisie): Erreurs {
  const analyse = dossierSchema.safeParse(versEntree(saisie));
  const erreurs = analyse.success
    ? {}
    : erreursAffichees(saisie, erreursZod(analyse.error));
  if (!saisie.consentement) erreurs.consentement = [MESSAGE_CONSENTEMENT];
  return erreurs;
}

export function validerEtape(saisie: Saisie, etape: Etape): Erreurs {
  return Object.fromEntries(
    Object.entries(validerSaisie(saisie)).filter(([cle]) => etapeDeCle(cle) === etape),
  );
}

export function premiereEtapeEnErreur(erreurs: Erreurs): Etape | null {
  const etapes = Object.keys(erreurs).map(etapeDeCle);
  return etapes.length ? (Math.min(...etapes) as Etape) : null;
}

/** Étape la plus avancée atteignable avec cette saisie, de 1 à 5. */
export function etapeAccessible(saisie: Saisie): Etape {
  return premiereEtapeEnErreur(validerSaisie(saisie)) ?? 5;
}
