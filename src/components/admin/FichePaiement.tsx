import type { ReactNode } from "react";

import { espacer } from "@/components/ui/Texte.typo";
import type { PaiementAVerifier } from "@/server/admin/paiements";
import { MOTIF_DECLARATION } from "@/server/paiement/transitions";
import { type StatutDossier, STATUTS_DOSSIER } from "@/server/validation/constantes";

import { ActionsPaiement } from "./ActionsPaiement";
import styles from "./FichePaiement.module.css";
import { formatMoyen, neutraliser } from "./format";
import { analyserMontants, montantsConcordants, type Verdict } from "./montants";
import { Marque, type SigneMarque, type TonMarque } from "./Statut";
import { Horodatage, LienReference, Montant } from "./Valeurs";

/** Sans marque jaune : dans la fiche, cette couleur est réservée à « Valider ». */
const VERDICTS: Record<
  Exclude<Verdict, "a-rapprocher">,
  { ton: TonMarque; signe: SigneMarque; libelle: string }
> = {
  conforme: { ton: "terre", signe: "coche", libelle: "Aucun écart" },
  "trop-percu": { ton: "bleu", signe: "plus", libelle: "Trop-perçu" },
  insuffisant: { ton: "corail", signe: "barre", libelle: "Il manque" },
  "deja-payee": { ton: "corail", signe: "attention", libelle: "Inscription déjà payée" },
  annulee: { ton: "corail", signe: "attention", libelle: "Inscription annulée" },
};

const EXPLICATIONS: Partial<Record<Verdict, string>> = {
  insuffisant: "Le total dû n’est pas couvert : ce paiement ne peut pas être validé.",
  "deja-payee": "Ce versement vient en plus : son remboursement sera à étudier.",
  annulee: "Ce versement n’était plus attendu : son remboursement sera à étudier.",
};

/**
 * Ce que le motif de vérification apprend de plus que « déclaré par le payeur », vrai de toute
 * déclaration : une référence déjà déclarée ailleurs, une annonce du prestataire…
 */
export function motifParticulier(motif: string | null): string | null {
  return motif?.replace(MOTIF_DECLARATION, "").trim() || null;
}

type PaiementADecider = Omit<PaiementAVerifier, "cible">;

interface PropsFicheDecision {
  paiement: PaiementADecider;
  inscription: { reference: string; statut: StatutDossier; montantFcfa: number };
  /** Qui paie (file) ou rappel de l’état (fiche d’inscription) ; `titre` nomme la fiche. */
  titre: ReactNode;
  children?: ReactNode;
  /** Page qui affiche la fiche. */
  retour: string;
}

/** Un paiement à vérifier : montant, verdict, référence et commandes, en une bande si possible. */
export function FicheDecision({
  paiement,
  inscription,
  titre,
  children,
  retour,
}: PropsFicheDecision) {
  const { id, montantFcfa: demande, montantRecuFcfa: recu } = paiement;
  const montants = { attendu: inscription.montantFcfa, demande, recu };
  const { verdict, retenu, ecart } = analyserMontants(montants, inscription.statut);
  const marque = verdict === "a-rapprocher" ? null : VERDICTS[verdict];
  const chiffre = verdict === "trop-percu" || verdict === "insuffisant";
  const explication = EXPLICATIONS[verdict];
  const motif = motifParticulier(paiement.motifVerification);
  const detailler = !montantsConcordants(montants);
  const declare = paiement.prestataire === "DECLARE";
  const ancre = `paiement-${id}`;

  return (
    <article id={ancre} className={styles.cadre} aria-labelledby={`${ancre}-titre`}>
      <div className={styles.fiche}>
        <header className={styles.tete}>
          <h2 id={`${ancre}-titre`} className={styles.nom}>
            {titre}
          </h2>
          {children}
        </header>

        <div className={styles.verdict}>
          <p className={styles.montant}>
            <span className="lecteur-seul">{"Montant\u00A0: "}</span>
            <Montant valeur={retenu} />
          </p>
          {marque ? (
            <Marque ton={marque.ton} signe={marque.signe}>
              {marque.libelle}
              {chiffre ? (
                <>
                  {" "}
                  <Montant valeur={ecart} />
                </>
              ) : null}
            </Marque>
          ) : (
            <p>Montant attendu, à comparer au relevé</p>
          )}
        </div>

        {detailler || explication || motif ? (
          <div className={styles.precisions}>
            {detailler ? (
              <dl className={styles.comparaison}>
                <div>
                  <dt>Attendu</dt>
                  <dd>
                    <Montant valeur={montants.attendu} />
                  </dd>
                </div>
                <div>
                  <dt>Demandé</dt>
                  <dd>
                    <Montant valeur={demande} />
                  </dd>
                </div>
                <div>
                  <dt>Reçu</dt>
                  <dd>{recu === null ? "Non communiqué" : <Montant valeur={recu} />}</dd>
                </div>
              </dl>
            ) : null}
            {explication ? <p>{espacer(explication)}</p> : null}
            {motif ? <p>{espacer(neutraliser(motif))}</p> : null}
          </div>
        ) : null}

        <dl className={styles.faits}>
          <div>
            <dt>{declare ? "Référence déclarée" : "Référence du prestataire"}</dt>
            <dd className={styles.reference}>
              {(declare ? paiement.referenceDeclaree : paiement.referencePrestataire) ??
                "Non communiquée"}
            </dd>
          </div>
          <div>
            <dt>Moyen</dt>
            <dd>{formatMoyen(paiement.moyen, paiement.prestataire)}</dd>
            <dd className={styles.date}>
              {declare ? "Déclaré le " : "Commencé le "}
              <Horodatage date={paiement.createdAt} />
            </dd>
          </div>
        </dl>

        <div className={styles.actions}>
          <ActionsPaiement
            paiement={{ ...paiement, statut: "A_VERIFIER" }}
            inscription={inscription}
            retour={retour}
          />
        </div>
      </div>
    </article>
  );
}

/** Une fiche de la file des paiements à vérifier. */
export function FichePaiement({
  paiement,
  retour,
}: {
  paiement: PaiementAVerifier;
  retour: string;
}) {
  const { cible } = paiement;
  const statut = STATUTS_DOSSIER.find((valeur) => valeur === cible?.statut);
  // Le moteur rattache toujours un paiement à une inscription ; sinon, rien n’est décidable ici.
  if (!cible || !statut) {
    return (
      <article id={`paiement-${paiement.id}`} className={styles.cadre}>
        <p className={styles.fiche}>
          Un paiement n’est rattaché à aucune inscription. Prévenez l’administrateur du site.
        </p>
      </article>
    );
  }
  return (
    <FicheDecision
      paiement={paiement}
      inscription={{
        reference: cible.reference,
        statut,
        montantFcfa: cible.montantAttenduFcfa,
      }}
      titre={cible.libelle}
      retour={retour}
    >
      <p className={styles.inscription}>
        <span>{cible.genre === "CLUB" ? "Club" : "Dossier"}</span>
        <LienReference reference={cible.reference} />
      </p>
    </FicheDecision>
  );
}
