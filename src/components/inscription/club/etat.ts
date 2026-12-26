// Logique de l’inscription d’un club : saisie, mémoire de session, validation, envoi.
import { appelerAction } from "@/components/inscription/commun/appel";
import { cleDEnvoi, oublierCle } from "@/components/inscription/commun/cle";
import {
  lireDossierCree,
  memoriserCreation,
  type DossierMemorise,
} from "@/components/inscription/commun/memoire";
import { regrouperErreurs } from "@/components/inscription/paiement/logique";
import type { ClubCree } from "@/server/inscriptions/creation";
import { erreursZod, type Erreurs, type Resultat } from "@/server/types";
import { inscriptionClubSchema } from "@/server/validation/club";

export const CLE_CLUB = "daloa2028.inscription.club";

export const MESSAGE_CONSENTEMENT =
  "Votre accord est nécessaire pour enregistrer l’inscription.";

const TEXTES = [
  "nomClub",
  "ville",
  "nom",
  "prenoms",
  "fonction",
  "email",
  "telephone",
  "nombreDelegues",
] as const;

export type ChampTexte = (typeof TEXTES)[number];
export type SaisieClub = Record<ChampTexte, string> & {
  consentement: boolean;
  /** Accord facultatif du contact aux messages d’information. */
  accordInformation: boolean;
};

/** Clés d’erreur qui ont un champ à l’écran ; les autres vont dans `_global`. */
export const CHAMPS_CLUB = [
  "nomClub",
  "ville",
  "contact.nom",
  "contact.prenoms",
  "contact.fonction",
  "contact.email",
  "contact.telephone",
  "nombreDelegues",
  "consentement",
] as const;

export function saisieVierge(): SaisieClub {
  return {
    ...(Object.fromEntries(TEXTES.map((champ) => [champ, ""])) as Record<ChampTexte, string>),
    consentement: false,
    accordInformation: false,
  };
}

export type Stockage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function stockageSession(): Stockage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

/** Saisie vierge si la mémoire est absente, corrompue ou indisponible. */
export function restaurerSaisie(stockage: Stockage | null = stockageSession()): SaisieClub {
  const saisie = saisieVierge();
  try {
    const lu: unknown = JSON.parse(stockage?.getItem(CLE_CLUB) ?? "null");
    if (typeof lu !== "object" || lu === null) return saisie;
    const valeurs = lu as Record<string, unknown>;
    for (const champ of TEXTES) {
      const valeur = valeurs[champ];
      if (typeof valeur === "string") saisie[champ] = valeur;
    }
    saisie.consentement = valeurs.consentement === true;
    saisie.accordInformation = valeurs.accordInformation === true;
  } catch {
    // Contenu illisible : on repart d’un formulaire vide.
  }
  return saisie;
}

export function sauvegarderSaisie(
  saisie: SaisieClub,
  stockage: Stockage | null = stockageSession(),
): void {
  try {
    stockage?.setItem(CLE_CLUB, JSON.stringify(saisie));
  } catch {
    // Stockage plein ou refusé : la saisie reste dans la page.
  }
}

export function effacerSaisie(stockage: Stockage | null = stockageSession()): void {
  try {
    stockage?.removeItem(CLE_CLUB);
  } catch {
    // Rien à effacer si le stockage est indisponible.
  }
}

/** L’objet attendu par `creerInscriptionClub`. Aucun montant. */
export function versEntree(saisie: SaisieClub) {
  const { nomClub, ville, nom, prenoms, fonction, email, telephone, nombreDelegues } = saisie;
  const { accordInformation } = saisie;
  return {
    nomClub,
    ville,
    contact: { nom, prenoms, fonction, email, telephone, accordInformation },
    nombreDelegues,
  };
}

export function validerClub(saisie: SaisieClub): Erreurs {
  const lu = inscriptionClubSchema.safeParse(versEntree(saisie));
  const erreurs = lu.success ? {} : regrouperErreurs(erreursZod(lu.error), CHAMPS_CLUB);
  if (!saisie.consentement) erreurs.consentement = [MESSAGE_CONSENTEMENT];
  return erreurs;
}

export type Envoi =
  | { type: "cree"; dossier: DossierMemorise }
  | { type: "erreur"; erreurs: Erreurs };

/** Valide, crée le dossier, le mémorise, puis efface la saisie. */
export async function envoyerClub(
  saisie: SaisieClub,
  creer: (entree: unknown) => Promise<Resultat<ClubCree>>,
): Promise<Envoi> {
  const locales = validerClub(saisie);
  if (Object.keys(locales).length) return { type: "erreur", erreurs: locales };

  const entree = versEntree(saisie);
  const cleIdempotence = cleDEnvoi("club", entree);
  const resultat = await appelerAction(() => creer({ ...entree, cleIdempotence }));
  if (!resultat.ok) {
    return { type: "erreur", erreurs: regrouperErreurs(resultat.erreurs, CHAMPS_CLUB) };
  }
  const dossier: DossierMemorise = {
    genre: "club",
    reference: resultat.reference,
    // Même forme que celle enregistrée par le serveur.
    email: saisie.email.trim().toLowerCase(),
    montantFcfa: resultat.montantFcfa,
    statut: resultat.statut,
    virementRequis: resultat.virementRequis,
  };
  memoriserCreation(dossier);
  effacerSaisie();
  oublierCle("club");
  return { type: "cree", dossier };
}

/** Le club créé pendant cette session, s’il y en a un ; un club seulement consulté n’en est pas un. */
export function clubMemorise(): DossierMemorise | null {
  return lireDossierCree("club");
}
