import { Texte } from "@/components/ui/Texte";
import { espacer } from "@/components/ui/Texte.typo";
import type { StatutDossier, StatutPaiement } from "@/server/validation/constantes";

import styles from "./ActionsPaiement.module.css";
import {
  soumettreAnnulation,
  soumettreRefus,
  soumettreReverification,
  soumettreValidation,
} from "./soumissionsPaiement";
import { ConfirmationAction } from "./ConfirmationAction";
import type { Saisie } from "./FormulaireAction";
import { analyserMontants, type AnalyseMontants } from "./montants";
import { Montant } from "./Valeurs";

const MOTIF_MAX = 500;

interface PropsActionsPaiement {
  paiement: {
    id: string;
    statut: StatutPaiement;
    prestataire: string;
    montantFcfa: number;
    montantRecuFcfa: number | null;
  };
  inscription: { reference: string; statut: StatutDossier; montantFcfa: number };
  /** Page qui affiche ces actions. */
  retour: string;
}

function Suite({ verdict, ecart }: AnalyseMontants) {
  switch (verdict) {
    case "deja-payee":
      return (
        <Texte>
          L’inscription est déjà payée : ce versement sera compté comme encaissé, avec la mention
          « remboursement à étudier » dans l’historique. Cette décision est définitive.
        </Texte>
      );
    case "annulee":
      return (
        <Texte>
          L’inscription est annulée et le restera : ce versement sera compté comme encaissé, avec
          la mention « remboursement à étudier » dans l’historique. Cette décision est définitive.
        </Texte>
      );
    case "trop-percu":
      return (
        <p>
          {espacer("L’inscription passera au statut « Payé ». Le trop-perçu de ")}
          <Montant valeur={ecart} /> sera noté dans l’historique. Cette
          décision est définitive.
        </p>
      );
    default:
      return (
        <Texte>L’inscription passera au statut « Payé ». Cette décision est définitive.</Texte>
      );
  }
}

/**
 * Décisions sur un paiement : valider ou refuser s’il est à vérifier, revérifier s’il est resté
 * sans réponse du prestataire. Ne rend rien pour un paiement qui n’attend aucune décision.
 */
export function ActionsPaiement({ paiement, inscription, retour }: PropsActionsPaiement) {
  const { id, statut, prestataire } = paiement;
  const { reference } = inscription;
  const champs = { paiementId: id };
  const ancre = `paiement-${id}`;

  if (statut === "INITIE" && (prestataire === "CINETPAY" || prestataire === "PAYSECUREHUB")) {
    return (
      <div className={styles.actions}>
        <ConfirmationAction
          ancre={`${ancre}-reverifier`}
          libelle="Revérifier"
          precision={`le paiement en ligne de ${reference}`}
          action={soumettreReverification}
          champs={champs}
          retour={retour}
          envoyer="Interroger le prestataire"
          enCours="Lecture en cours…"
        >
          <Texte>
            {`L’état de ce paiement en ligne sera relu auprès du prestataire pour ${reference}. S’il a abouti, l’inscription sera mise à jour ; si son lien a expiré, il sera marqué « Échoué ».`}
          </Texte>
        </ConfirmationAction>
      </div>
    );
  }
  if (statut !== "A_VERIFIER") return null;

  const analyse = analyserMontants(
    {
      attendu: inscription.montantFcfa,
      demande: paiement.montantFcfa,
      recu: paiement.montantRecuFcfa,
    },
    inscription.statut,
  );
  const ouverte = analyse.verdict !== "deja-payee" && analyse.verdict !== "annulee";
  const motif: Saisie = {
    nom: "motif",
    label: "Motif du refus (facultatif)",
    aide: "Le payeur lira ce motif dans le suivi de son inscription.",
    lignes: 3,
    maxLength: MOTIF_MAX,
  };

  return (
    <div className={styles.actions}>
      {analyse.validable ? (
        <ConfirmationAction
          ancre={`${ancre}-valider`}
          groupe={ancre}
          libelle="Valider"
          precision={`le paiement de ${reference}`}
          action={soumettreValidation}
          champs={champs}
          retour={retour}
          envoyer="Confirmer la validation"
          enCours="Validation en cours…"
        >
          <p>
            Vous validez <Montant valeur={analyse.retenu} /> pour{" "}
            <span className={styles.reference}>{reference}</span>.
          </p>
          {paiement.montantRecuFcfa === null ? (
            <Texte>Assurez-vous d’abord que le relevé montre bien ce versement.</Texte>
          ) : null}
          <Suite {...analyse} />
        </ConfirmationAction>
      ) : null}
      <ConfirmationAction
        ancre={`${ancre}-refuser`}
        groupe={ancre}
        libelle="Refuser"
        couleurLibelle="lilas"
        precision={`le paiement de ${reference}`}
        action={soumettreRefus}
        champs={champs}
        retour={retour}
        saisies={[motif]}
        envoyer="Confirmer le refus"
        enCours="Refus en cours…"
        couleur="corail"
        icone="croix"
      >
        <p>
          Vous refusez le paiement de <Montant valeur={analyse.retenu} /> pour{" "}
          <span className={styles.reference}>{reference}</span>.
        </p>
        {ouverte ? (
          <Texte>
            S’il ne reste aucun autre paiement à vérifier, l’inscription repassera « En attente de
            paiement » et le payeur pourra recommencer.
          </Texte>
        ) : null}
        {prestataire === "DECLARE" ? null : (
          <Texte>
            Le prestataire annonce une somme encaissée : le refus ne la rembourse pas. Le
            remboursement se traite à part.
          </Texte>
        )}
        <Texte>Cette décision est définitive.</Texte>
      </ConfirmationAction>
    </div>
  );
}

interface PropsActionAnnulation {
  inscription: { reference: string; statut: StatutDossier; montantFcfa: number };
  /** Nombre de paiements encore à vérifier pour cette inscription. */
  paiementsAVerifier?: number;
  retour: string;
}

/** Annulation d’un dossier ou d’un club non payé ; explique pourquoi quand c’est impossible. */
export function ActionAnnulation({
  inscription,
  paiementsAVerifier = 0,
  retour,
}: PropsActionAnnulation) {
  const { reference, statut, montantFcfa } = inscription;
  if (statut === "PAYE") {
    return (
      <Texte>
        Cette inscription est payée : elle ne s’annule pas ici. Le comité doit d’abord décider du
        remboursement.
      </Texte>
    );
  }
  if (statut === "ANNULE") {
    return <Texte>Cette inscription est annulée. Elle ne peut pas être rouverte.</Texte>;
  }
  return (
    <div className={styles.actions}>
      <ConfirmationAction
        ancre="annuler-inscription"
        libelle="Annuler l’inscription"
        precision={reference}
        couleurLibelle="lilas"
        action={soumettreAnnulation}
        champs={{ reference }}
        retour={retour}
        saisies={[
          {
            nom: "motif",
            label: "Motif de l’annulation (facultatif)",
            aide: "Gardé dans l’historique, pour le comité seulement.",
            lignes: 3,
            maxLength: MOTIF_MAX,
          },
        ]}
        envoyer="Confirmer l’annulation"
        enCours="Annulation en cours…"
        couleur="corail"
        icone="croix"
      >
        <p>
          Vous annulez l’inscription <span className={styles.reference}>{reference}</span>, d’un
          montant de <Montant valeur={montantFcfa} /> non réglé.
        </p>
        {paiementsAVerifier > 0 ? (
          <Texte>
            Attention : un paiement déclaré est encore à vérifier. Il restera dans la file, car une
            somme a pu être versée.
          </Texte>
        ) : null}
        <Texte>
          Le payeur ne pourra plus payer cette inscription. Cette décision est définitive.
        </Texte>
      </ConfirmationAction>
    </div>
  );
}
