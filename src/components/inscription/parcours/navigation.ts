// Circulation entre les étapes : décisions pures, sans React ni DOM.
import type { DossierMemorise } from "@/components/inscription/commun/memoire";
import type { Reglement } from "@/components/inscription/paiement/mode";

import { etapeAccessible, saisieInitiale, type Etape, type Saisie } from "./etat";

/** La dernière étape ne s’appelle « Paiement » que si l’on peut payer. */
export function nomsEtapes(reglement: Reglement): string[] {
  const derniere = reglement === "a-venir" ? "Référence" : "Paiement";
  return ["Pour qui", "Identité", "Formule", "Séjour", "Récapitulatif", derniere];
}

/** Ce que porte une entrée de l’historique du navigateur. Aucune donnée personnelle. */
export interface Entree {
  etape: Etape;
  /** Nombre d’entrées du parcours placées avant celle-ci. */
  rang: number;
  /** Étape de l’entrée précédente, si elle appartient au parcours. */
  depuis?: Etape;
}

const CLE = "parcoursInscription";

function estEtape(valeur: unknown): valeur is Etape {
  return Number.isInteger(valeur) && (valeur as number) >= 1 && (valeur as number) <= 6;
}

export function lireEntree(etat: unknown): Entree | null {
  const lue = (etat as Record<string, unknown> | null)?.[CLE] as Partial<Entree> | undefined;
  if (!lue || !estEtape(lue.etape) || !Number.isInteger(lue.rang) || lue.rang! < 0) return null;
  return {
    etape: lue.etape,
    rang: lue.rang!,
    ...(estEtape(lue.depuis) ? { depuis: lue.depuis } : {}),
  };
}

/**
 * État à écrire dans l’historique. `socle` garde les clés internes de Next : une entrée
 * qui ne les porte pas provoque un rechargement au retour arrière.
 */
export function avecEntree(socle: unknown, etat: unknown, entree: Entree): object {
  return { ...(socle as object | null), ...(etat as object | null), [CLE]: entree };
}

/** Étape à montrer après un retour ou une avance du navigateur, jamais au-delà du permis. */
export function etapeDemandee(entree: Entree | null, courante: Etape, saisie: Saisie): Etape {
  return Math.min(entree?.etape ?? courante, etapeAccessible(saisie)) as Etape;
}

/** Vrai quand toutes les étapes déjà parcourues restent valables : retour direct au récapitulatif. */
export function peutRejoindreRecapitulatif(saisie: Saisie, etape: Etape, plusLoin: Etape): boolean {
  return etape < 5 && plusLoin >= 5 && etapeAccessible(saisie) === 5;
}

/** Étape qui suit une étape valide. */
export function etapeSuivante(saisie: Saisie, etape: Etape, plusLoin: Etape): Etape {
  if (peutRejoindreRecapitulatif(saisie, etape, plusLoin)) return 5;
  return Math.min(etape + 1, 5) as Etape;
}

export interface Depart {
  saisie: Saisie;
  etape: Etape;
  dossier: DossierMemorise | null;
}

/**
 * Premier écran : une saisie commencée passe avant un dossier déjà créé (la saisie est
 * effacée à la création, donc elle est plus récente). Les clubs ont leur propre page.
 */
export function depart(
  parcours: { saisie: Saisie; etape: Etape } | null,
  dossier: DossierMemorise | null,
  entree: Entree | null,
): Depart {
  if (parcours && parcours.saisie.type !== "") {
    const { saisie, etape } = parcours;
    return { saisie, etape: etapeDemandee(entree, etape, saisie), dossier: null };
  }
  return {
    saisie: saisieInitiale(),
    etape: 1,
    dossier: dossier?.genre === "dossier" ? dossier : null,
  };
}
