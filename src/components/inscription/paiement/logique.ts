// Logique pure du paiement : ni React ni DOM.
import { evenement } from "@/content/evenement";
import type { PaiementDemarre } from "@/server/paiement/parcours";
import { erreursZod, type Erreurs, type Resultat } from "@/server/types";
import type { StatutDossier } from "@/server/validation/constantes";
import { declarerPaiementSchema } from "@/server/validation/paiement";

export type Genre = "dossier" | "club";

export type Suite =
  | { type: "redirection"; url: string; montantFcfa: number }
  | { type: "declaration"; montantFcfa: number }
  | { type: "statut"; statut: "PAYE" | "PAIEMENT_A_VERIFIER"; montantFcfa: number }
  | { type: "erreur"; erreurs: Erreurs };

/** Ce que l’écran doit faire après `demarrerPaiement`. */
export function suiteDemarrage(resultat: Resultat<PaiementDemarre>): Suite {
  if (!resultat.ok) return { type: "erreur", erreurs: resultat.erreurs };
  const { montantFcfa } = resultat;
  switch (resultat.etape) {
    case "redirection":
      return { type: "redirection", url: resultat.url, montantFcfa };
    case "declaration":
      return { type: "declaration", montantFcfa };
    case "confirme":
      return { type: "statut", statut: "PAYE", montantFcfa };
    case "verification":
      return { type: "statut", statut: "PAIEMENT_A_VERIFIER", montantFcfa };
  }
}

/** Les erreurs sans champ à l’écran (référence, e-mail) rejoignent l’erreur générale. */
export function regrouperErreurs(erreurs: Erreurs, champs: readonly string[]): Erreurs {
  const regroupees: Erreurs = {};
  for (const [cle, messages] of Object.entries(erreurs)) {
    const destination = champs.includes(cle) ? cle : "_global";
    regroupees[destination] = [...(regroupees[destination] ?? []), ...messages];
  }
  return regroupees;
}

export const CHAMPS_DECLARATION = ["moyen", "referenceTransaction"] as const;

/** Pré-validation de la déclaration ; le serveur valide à nouveau. */
export function erreursDeclaration(saisie: {
  reference: string;
  email: string;
  moyen: unknown;
  referenceTransaction: unknown;
}): Erreurs | null {
  const lu = declarerPaiementSchema.safeParse({
    ...saisie,
    // Aucun choix coché : « obligatoire » plutôt que « valeur hors liste ».
    moyen: saisie.moyen || undefined,
  });
  return lu.success ? null : regrouperErreurs(erreursZod(lu.error), CHAMPS_DECLARATION);
}

/** Verrou synchrone contre le double clic : l’état React arrive trop tard. */
export function creerVerrou() {
  let pris = false;
  return {
    prendre(): boolean {
      if (pris) return false;
      pris = true;
      return true;
    },
    rendre(): void {
      pris = false;
    },
  };
}

export function adresseRetour(reference: string, issue: "succes" | "echec"): string {
  return `/inscription/paiement/retour?reference=${encodeURIComponent(reference)}&issue=${issue}`;
}

/** La confirmation ne s’affiche qu’une fois le règlement fait, déclaré ou devenu sans objet. */
export type StatutConfirme = Exclude<StatutDossier, "EN_ATTENTE_PAIEMENT">;

export interface TextesConfirmation {
  titre: string;
  fait: string;
  reste: string;
}

export function textesConfirmation(genre: Genre, statut: StatutConfirme): TextesConfirmation {
  const club = genre === "club";
  const inscription = club ? "L’inscription de votre club" : "Votre inscription";
  switch (statut) {
    case "PAYE":
      return {
        titre: club ? "Cotisation payée" : "Inscription payée",
        fait: `${inscription} est enregistrée et le paiement est reçu.`,
        reste: club
          ? "Vous n’avez plus rien à régler."
          : `Vous n’avez plus rien à régler. Rendez-vous à ${evenement.ville}, en\u00A0${evenement.periode.toLowerCase()}.`,
      };
    case "PAIEMENT_A_VERIFIER":
      return {
        titre: "Paiement à vérifier",
        fait: `${inscription} et votre paiement sont enregistrés.`,
        reste: "Le comité doit vérifier le paiement. Ne payez pas une seconde fois.",
      };
    case "ANNULE":
      return {
        titre: "Inscription annulée",
        fait: `${inscription} est annulée.`,
        reste: "Ne payez pas. Pour toute question, adressez-vous au comité.",
      };
  }
}
