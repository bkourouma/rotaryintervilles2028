// Échéancier et versements d’une entreprise, avec le double regard. Les boutons suivent
// `permissions` du moteur et `controleValidation` ; le moteur refuse de toute façon.
import Link from "next/link";

import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import { type Fait, Faits } from "@/components/admin/dossiers/Fiche";
import { formatDateHeure } from "@/components/admin/format";
import { Montant } from "@/components/admin/Valeurs";
import { PiecesSponsor } from "@/components/admin/sponsors/pieces/PiecesSponsor";
import { espacer } from "@/components/ui/Texte.typo";
import { Titre } from "@/components/ui/Titre";
import { formatFCFA } from "@/lib/format";
import { aujourdhui, formaterJour } from "@/server/projet/dates";
import { LIBELLES_MOYEN_VERSEMENT, MOYENS_VERSEMENT } from "@/server/sponsors/constantes";
import type { SuiviEngagement, VersementLu } from "@/server/sponsors/engagements";

import { lienEntreprise } from "../chemins";
import {
  annulerLeVersement,
  modifierLEcheance,
  planifierUnVersement,
  saisirLaReception,
  supprimerLeVersement,
  validerLeVersement,
} from "./actions";
import { MarqueVersement } from "./etats";
import styles from "./Fiche.module.css";
import { type ChampFiche, FormulaireFiche } from "./FormulaireFiche";
import {
  consignesReception,
  controleValidation,
  empreinteVersement,
  lignesTotaux,
  montantAffiche,
  trierVersements,
} from "./logique";

const saisiesEcheance = (v?: VersementLu): ChampFiche[] => [
  {
    genre: "montant",
    nom: "montantAttenduFcfa",
    label: "Montant attendu en FCFA",
    aide: "Nombre entier, sans décimale.",
    required: true,
    initiale: v && String(v.montantAttenduFcfa),
  },
  {
    genre: "date",
    nom: "datePrevue",
    label: "Date prévue",
    required: true,
    initiale: v?.datePrevue,
  },
];

const saisiesReception = (v: VersementLu, jour: string): ChampFiche[] => [
  {
    genre: "montant",
    nom: "montantRecuFcfa",
    label: "Montant reçu en FCFA",
    aide: `La somme réellement reçue. Attendu\u00A0: ${espacer(formatFCFA(v.montantAttenduFcfa))}.`,
    required: true,
    initiale: v.montantRecuFcfa === null ? undefined : String(v.montantRecuFcfa),
  },
  {
    genre: "date",
    nom: "dateReception",
    label: "Date de réception",
    required: true,
    max: jour,
    initiale: v.dateReception ?? undefined,
  },
  {
    genre: "liste",
    nom: "moyen",
    label: "Moyen",
    required: true,
    initiale: v.moyen ?? undefined,
    options: MOYENS_VERSEMENT.map((valeur) => ({
      valeur,
      libelle: LIBELLES_MOYEN_VERSEMENT[valeur],
    })),
  },
];

/** « Untel, le 3 mars 2027 à 14 h 05 » */
const signature = (nom: string | null, le: string | null) =>
  [nom ?? "Compte inconnu", le && `le ${formatDateHeure(new Date(le))}`]
    .filter(Boolean)
    .join(", ");

/** Qui a fait quoi. Sur un versement clos, ces faits sont repliés sous « Suivi ». */
function faitsSuivi(v: VersementLu): Fait[] {
  return [
    ...(v.montantRecuFcfa !== null
      ? [{ terme: "Réception saisie par", fait: v.recuSaisiPar ?? "Compte inconnu" }]
      : []),
    ...(v.recuModifiePar
      ? [
          {
            terme: "Dernière modification (réception ou justificatif) par",
            fait: v.recuModifiePar,
            large: true,
          },
        ]
      : []),
    ...(v.etat === "ANNULE"
      ? [{ terme: "Annulé par", fait: signature(v.annulePar, v.annuleLe), large: true }]
      : []),
  ];
}

const clos = ({ etat }: VersementLu) => etat === "VALIDE" || etat === "ANNULE";

function faitsVersement(v: VersementLu): Fait[] {
  const recu = v.montantRecuFcfa !== null;
  return [
    { terme: "Date prévue", fait: formaterJour(v.datePrevue) },
    ...(recu
      ? [
          ...(v.montantRecuFcfa === v.montantAttenduFcfa
            ? []
            : [{ terme: "Montant attendu", fait: <Montant valeur={v.montantAttenduFcfa} /> }]),
          {
            terme: "Reçu le",
            fait: v.dateReception ? formaterJour(v.dateReception) : "Non précisé",
          },
          {
            terme: "Moyen",
            fait: v.moyen ? LIBELLES_MOYEN_VERSEMENT[v.moyen] : "Non précisé",
          },
        ]
      : []),
    ...(clos(v) ? [] : faitsSuivi(v)),
    ...(v.valideLe
      ? [{ terme: "Validé par", fait: signature(v.validePar, v.valideLe), large: true }]
      : []),
    ...(v.etat === "ANNULE"
      ? [
          {
            terme: "Motif de l’annulation",
            fait: <span className={styles.notes}>{v.motifAnnulation}</span>,
            large: true,
          },
        ]
      : []),
    ...(v.referencePresente
      ? [
          {
            terme: "Référence dans la bibliothèque (ne vaut pas justificatif)",
            fait: v.reference ? (
              <Link href={`/admin/documents/fiche/${v.reference.id}`} className={styles.lien}>
                {v.reference.titre}
              </Link>
            ) : (
              "Un document que votre compte ne peut pas voir"
            ),
            large: true,
          },
        ]
      : []),
  ];
}

function Controle({ versement, seulCompte }: { versement: VersementLu; seulCompte: boolean }) {
  const controle = controleValidation(versement, { seulCompte });
  if (!controle || versement.etat === "ATTENDU") return null;
  return (
    <div className={styles.controle}>
      {controle.raison ? <p>{controle.raison}</p> : null}
      {controle.conseil ? <p>{controle.conseil}</p> : null}
    </div>
  );
}

function Commandes({
  entrepriseId,
  versement,
  seulCompte,
  jour,
}: {
  entrepriseId: string;
  versement: VersementLu;
  seulCompte: boolean;
  jour: string;
}) {
  const { id, etat, permissions } = versement;
  const retour = lienEntreprise(entrepriseId);
  const champs = { entrepriseId, versementId: id };
  const empreinte = empreinteVersement(versement);
  const groupe = `versement-${id}`;
  const montant = espacer(formatFCFA(montantAffiche(versement)));
  const precision = `le versement de ${montant} prévu le ${formaterJour(versement.datePrevue)}`;
  const recu = versement.montantRecuFcfa !== null;

  return (
    <>
    <div className={styles.actions}>
      {controleValidation(versement)?.possible ? (
        <ConfirmationAction
          ancre={`valider-${id}`}
          groupe={groupe}
          libelle="Valider"
          precision={precision}
          couleurLibelle="jaune"
          action={validerLeVersement}
          retour={retour}
          champs={{ ...champs, empreinte }}
          envoyer="Confirmer la validation"
          enCours="Validation…"
        >
          <p>
            {`Vous confirmez que ${montant} ont été reçus${versement.dateReception ? ` le ${formaterJour(versement.dateReception)}` : ""} et que le justificatif le prouve. La somme comptera comme encaissée. Ensuite, le versement ne se modifie plus\u00A0: seul un administrateur peut l’annuler.`}
          </p>
        </ConfirmationAction>
      ) : null}
      {permissions.modifiable ? (
        <FormulaireFiche
          // Remonté après l’enregistrement : le dépliant se referme.
          key={`reception-${empreinte}`}
          action={saisirLaReception}
          retour={retour}
          champs={champs}
          saisies={saisiesReception(versement, jour)}
          envoyer={recu ? "Enregistrer la correction" : "Enregistrer la réception"}
          depliant={{
            ancre: `reception-${id}`,
            groupe,
            libelle: recu ? "Corriger la réception" : "Saisir la réception",
            precision: `pour ${precision}`,
            couleur: recu ? "lilas" : "jaune",
          }}
        >
          {consignesReception(versement, { seulCompte }).map((consigne) => (
            <p key={consigne}>{consigne}</p>
          ))}
        </FormulaireFiche>
      ) : null}
      {permissions.modifiable ? (
        <FormulaireFiche
          key={`echeance-${empreinte}-${versement.datePrevue}`}
          action={modifierLEcheance}
          retour={retour}
          champs={champs}
          saisies={saisiesEcheance(versement)}
          envoyer="Enregistrer l’échéance"
          depliant={{
            ancre: `echeance-${id}`,
            groupe,
            libelle: "Modifier l’échéance",
            precision: `pour ${precision}`,
          }}
        />
      ) : null}
      {permissions.supprimable ? (
        <ConfirmationAction
          ancre={`supprimer-${id}`}
          groupe={groupe}
          libelle="Supprimer"
          precision={precision}
          couleurLibelle="lilas"
          action={supprimerLeVersement}
          retour={retour}
          champs={champs}
          envoyer="Supprimer définitivement"
          enCours="Suppression…"
          couleur="corail"
          icone="croix"
        >
          <p>
            {recu
              ? `Le versement et sa réception de ${montant} seront effacés, sans trace sur cette fiche.`
              : `Le versement de ${montant} sera effacé de l’échéancier.`}
          </p>
        </ConfirmationAction>
      ) : null}
    </div>
      {permissions.annulable ? (
        <div className={`${styles.actions} ${styles.aPart}`}>
        <ConfirmationAction
          ancre={`annuler-${id}`}
          groupe={groupe}
          libelle="Annuler le versement"
          precision={`de ${montant} prévu le ${formaterJour(versement.datePrevue)}`}
          couleurLibelle="lilas"
          action={annulerLeVersement}
          retour={retour}
          champs={{ ...champs, empreinte }}
          saisies={[
            {
              nom: "motif",
              label: "Motif de l’annulation",
              aide: "Visible de tous les comptes habilités.",
              lignes: 3,
              required: true,
              minLength: 3,
              maxLength: 500,
            },
          ]}
          envoyer="Annuler définitivement"
          enCours="Annulation…"
          couleur="corail"
          icone="croix"
        >
          <p>
            {`C’est définitif. Le versement de ${montant} reste visible, barré, avec votre motif, mais ne compte plus dans aucun total.`}
            {etat === "VALIDE" ? " La somme sera retirée du montant encaissé." : ""}
          </p>
        </ConfirmationAction>
        </div>
      ) : null}
    </>
  );
}

function Versement({
  entrepriseId,
  versement,
  seulCompte,
  jour,
}: {
  entrepriseId: string;
  versement: VersementLu;
  seulCompte: boolean;
  jour: string;
}) {
  const { id, etat, justificatifs, permissions } = versement;
  const annule = etat === "ANNULE";
  // Avant la réception, déposer une pièce écarte déjà son auteur de la validation : le dépôt
  // n’est proposé qu’ensuite. Une pièce déjà jointe reste visible.
  const montrerPieces = justificatifs.length > 0 || etat === "A_VALIDER";
  const bloque = permissions.modifiable && !permissions.supprimable && !permissions.annulable;
  return (
    <li
      id={`versement-${id}`}
      className={annule ? `${styles.versement} ${styles.clos}` : styles.versement}
    >
      <div className={styles.tete}>
        <h3 className={annule ? `${styles.montant} ${styles.barre}` : styles.montant}>
          <span className="lecteur-seul">
            {annule ? "Versement annulé de " : "Versement de "}
          </span>
          <Montant valeur={montantAffiche(versement)} />
        </h3>
        <MarqueVersement versement={versement} />
      </div>
      <Faits faits={faitsVersement(versement)} />
      {clos(versement) && faitsSuivi(versement).length > 0 ? (
        <details className={styles.suivi}>
          <summary>Suivi</summary>
          <Faits faits={faitsSuivi(versement)} />
        </details>
      ) : null}
      {/* Avant les pièces : qui en joint une ne peut plus valider. */}
      <Controle versement={versement} seulCompte={seulCompte} />
      {montrerPieces ? (
        <PiecesSponsor
          entrepriseId={entrepriseId}
          cible={{ versementId: id }}
          pieces={justificatifs}
          modifiable={permissions.modifiable && etat === "A_VALIDER"}
          titre="Justificatifs"
        />
      ) : null}
      {annule ? <p>Ce versement ne compte dans aucun total.</p> : null}
      <Commandes
        entrepriseId={entrepriseId}
        versement={versement}
        seulCompte={seulCompte}
        jour={jour}
      />
      {bloque ? (
        <p>
          Ce versement a eu un justificatif{"\u00A0"}: il ne se supprime plus. Un administrateur
          peut l’annuler.
        </p>
      ) : null}
    </li>
  );
}

export function SectionVersements({
  entrepriseId,
  suivi: { engagement, versements, totaux },
  seulCompte,
}: {
  entrepriseId: string;
  suivi: SuiviEngagement;
  /** Aucun autre compte n’a accès aux sponsors : personne ne pourrait valider. */
  seulCompte: boolean;
}) {
  const numeraire = engagement?.nature === "NUMERAIRE";
  const jour = aujourdhui();
  return (
    <section id="versements" className={styles.section} aria-labelledby="versements-titre">
      <Titre niveau={2} taille="m" id="versements-titre">
        Versements
      </Titre>
      {numeraire || versements.length > 0 ? (
        <dl className={styles.totaux}>
          {lignesTotaux(totaux).map(({ terme, valeur }) => (
            <div key={terme}>
              <dt>{terme}</dt>
              <dd>
                <Montant valeur={valeur} />
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {numeraire ? (
        <>
          <p>
            Deux comptes interviennent{"\u00A0"}: le premier saisit la réception et joint le
            justificatif, le second valide. Une somme ne compte comme encaissée qu’une fois
            validée.
          </p>
          <div className={styles.actions}>
            <FormulaireFiche
              key={versements.length}
              action={planifierUnVersement}
              retour={lienEntreprise(entrepriseId)}
              champs={{ entrepriseId }}
              saisies={saisiesEcheance()}
              envoyer="Ajouter à l’échéancier"
              depliant={{
                ancre: "versement-planifier",
                libelle: "Planifier un versement",
                precision: "de cette entreprise",
                couleur: versements.length === 0 ? "jaune" : "lilas",
              }}
            />
          </div>
        </>
      ) : (
        <p>
          {engagement
            ? "L’engagement est un apport en nature\u00A0: il n’y a pas de versement à suivre."
            : "Définissez d’abord un engagement en numéraire, puis planifiez ses versements ici."}
        </p>
      )}
      {versements.length > 0 ? (
        <ul role="list" className={styles.versements}>
          {trierVersements(versements).map((versement) => (
            <Versement
              key={versement.id}
              entrepriseId={entrepriseId}
              versement={versement}
              seulCompte={seulCompte}
              jour={jour}
            />
          ))}
        </ul>
      ) : numeraire ? (
        <p>Aucun versement planifié pour l’instant.</p>
      ) : null}
    </section>
  );
}
