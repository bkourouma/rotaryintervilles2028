// Paiements d'une inscription, dossier ou club.
import { Texte } from "@/components/ui/Texte";
import { espacer } from "@/components/ui/Texte.typo";
import type { DetailDossier } from "@/server/admin/dossiers";
import type { StatutDossier } from "@/server/validation/constantes";

import { ActionsPaiement } from "../ActionsPaiement";
import { FicheDecision, motifParticulier } from "../FichePaiement";
import { formatMoyen, neutraliser } from "../format";
import { StatutDuPaiement } from "../Statut";
import { Horodatage, Montant } from "../Valeurs";
import { type Fait, Faits, Section } from "./Fiche";
import styles from "./Fiche.module.css";

type Paiement = DetailDossier["dossier"]["paiements"][number];

interface PropsPaiements {
  paiements: readonly Paiement[];
  inscription: { reference: string; statut: StatutDossier; montantFcfa: number };
  /** Identifiant d'un compte du comité → nom. */
  noms: Readonly<Record<string, string>>;
  retour: string;
}

const estAVerifier = ({ statut }: Paiement) => statut === "A_VERIFIER";

/** Le numéro d’un paiement est son rang dans l’inscription : l’historique s’y réfère. */
const numeroter = (paiements: readonly Paiement[]) =>
  paiements.map((paiement, rang) => ({ paiement, numero: rang + 1 }));

function faitsDe(paiement: Paiement, noms: PropsPaiements["noms"]): Fait[] {
  const declare = paiement.prestataire === "DECLARE";
  const { montantRecuFcfa: recu, motifRefus, valideLe, validePar } = paiement;
  const motifVerification = motifParticulier(paiement.motifVerification);
  const faits: Fait[] = [
    { terme: "Moyen", fait: formatMoyen(paiement.moyen, paiement.prestataire) },
    { terme: "Montant demandé", fait: <Montant valeur={paiement.montantFcfa} /> },
    { terme: "Montant reçu", fait: recu === null ? "Non communiqué" : <Montant valeur={recu} /> },
    {
      terme: declare ? "Déclaré le" : "Commencé le",
      fait: <Horodatage date={paiement.createdAt} />,
    },
    {
      terme: declare ? "Référence déclarée" : "Référence du prestataire",
      fait:
        (declare ? paiement.referenceDeclaree : paiement.referencePrestataire) ??
        "Non communiquée",
      large: true,
    },
  ];
  if (motifVerification) {
    faits.push({
      terme: "Motif de vérification",
      fait: espacer(neutraliser(motifVerification)),
      large: true,
    });
  }
  if (motifRefus) {
    faits.push({
      terme: validePar ? "Motif du refus" : "Motif de l’échec",
      fait: espacer(neutraliser(motifRefus)),
      large: true,
    });
  }
  if (validePar && valideLe) {
    const nom = noms[validePar] ?? "Compte inconnu";
    faits.push({
      terme: paiement.statut === "CONFIRME" ? "Validé par" : "Refusé par",
      fait: (
        <>
          {nom}, le <Horodatage date={valideLe} />
        </>
      ),
      large: true,
    });
  } else if (paiement.confirmeLe) {
    faits.push({ terme: "Confirmé le", fait: <Horodatage date={paiement.confirmeLe} /> });
  }
  return faits;
}

/** Les décisions attendues, juste sous le résumé, présentées comme dans la file. */
export function PaiementsAVerifier({
  paiements,
  inscription,
  retour,
}: Omit<PropsPaiements, "noms">) {
  const attendus = numeroter(paiements).filter(({ paiement }) => estAVerifier(paiement));
  if (attendus.length === 0) return null;
  return (
    <div className={styles.decisions}>
      {attendus.map(({ paiement, numero }) => (
        <FicheDecision
          key={paiement.id}
          paiement={paiement}
          inscription={inscription}
          titre="Paiement à vérifier"
          retour={retour}
        >
          {paiements.length > 1 ? <p>Paiement {numero}</p> : null}
        </FicheDecision>
      ))}
    </div>
  );
}

/** Les paiements qui n’attendent pas de vérification. */
export function Paiements({ paiements, inscription, noms, retour }: PropsPaiements) {
  const autres = numeroter(paiements).filter(({ paiement }) => !estAVerifier(paiement));
  if (paiements.length === 0) {
    return (
      <Section titre="Paiements">
        <Texte>Aucun paiement pour cette inscription.</Texte>
      </Section>
    );
  }
  if (autres.length === 0) return null;
  return (
    <Section titre={autres.length < paiements.length ? "Autres paiements" : "Paiements"}>
      <ol role="list" className={styles.liste}>
        {autres.map(({ paiement, numero }) => (
          <li key={paiement.id} className={styles.article}>
            <div className={styles.tete}>
              <h3>Paiement {numero}</h3>
              <StatutDuPaiement statut={paiement.statut} />
            </div>
            <Faits faits={faitsDe(paiement, noms)} />
            <ActionsPaiement paiement={paiement} inscription={inscription} retour={retour} />
          </li>
        ))}
      </ol>
    </Section>
  );
}

export const numerosDePaiement = (paiements: readonly { id: string }[]) =>
  new Map(paiements.map(({ id }, rang) => [id, rang + 1]));
