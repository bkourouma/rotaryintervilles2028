"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { FocusTitre } from "@/components/inscription/commun/FocusTitre";
import { lireDossierMemorise } from "@/components/inscription/commun/memoire";
import { SansScript } from "@/components/inscription/commun/SansScript";
import { ReferenceTete, Tete } from "@/components/inscription/commun/Tete";
import { BlocPaiement } from "@/components/inscription/paiement/BlocPaiement";
import { Confirmation } from "@/components/inscription/paiement/Confirmation";
import { modeSelonMontant, reglementPossible, type ModePaiement } from "@/components/inscription/paiement/mode";
import { Capsule } from "@/components/ui/Capsule";
import { ListeFaits } from "@/components/ui/ListeFaits";
import { Texte } from "@/components/ui/Texte";
import { formatFCFA } from "@/lib/format";

import { Actualiser } from "./Elements";
import {
  libelleReprise,
  montantDe,
  motifEchec,
  SCENES_SITUATION,
  situation,
  suiteRetour,
  texteSituation,
  type Identifiants,
  type Issue,
} from "./logique";
import { Recherche } from "./Recherche";
import styles from "./Suivi.module.css";
import { useInscription } from "./useInscription";

/**
 * Retour de paiement : l’e-mail est toujours redemandé, et seul le statut relu en base
 * est affiché. `issue` ne prouve rien : elle ne règle que le ton des textes.
 */
export function Retour({
  mode,
  reference,
  issue,
}: {
  mode: ModePaiement;
  reference: string;
  issue: Issue;
}) {
  const { consultation, erreurs, setErreurs, enCours, consulter, remplacer } = useInscription();
  // `null` tant que le navigateur n’a pas pris la main : pas d’envoi natif du formulaire.
  const [emailInitial, setEmailInitial] = useState<string | null>(null);
  const racine = useRef<HTMLDivElement>(null);
  const focus = useRef(false);

  useEffect(() => {
    void Promise.resolve().then(() => {
      const memoire = lireDossierMemorise();
      // Proposé seulement : la personne valide elle-même.
      setEmailInitial(memoire && memoire.reference === reference ? memoire.email : "");
    });
  }, [reference]);

  const vue = consultation?.vue;
  const etat = vue ? situation(vue) : null;

  useEffect(() => {
    if (!focus.current) return;
    focus.current = false;
    racine.current?.querySelector<HTMLElement>("h1")?.focus();
  }, [etat]);

  async function rechercher(identifiants: Identifiants) {
    focus.current = true;
    if (!(await consulter(identifiants))) focus.current = false;
  }

  async function actualiser() {
    if (!consultation) return null;
    const avant = etat;
    focus.current = true;
    const suivante = await consulter(consultation);
    if (!suivante || situation(suivante) === avant) focus.current = false;
    return suivante?.statut ?? null;
  }

  if (!consultation || !vue || !etat) {
    return (
      <div ref={racine} className={styles.page}>
        <FocusTitre />
        <Tete titre="Retour de paiement" scene="roche" />
        <Texte data-avec-script>
          {issue === "echec"
            ? "Le paiement semble ne pas avoir abouti. Saisissez votre adresse e-mail pour voir le statut enregistré."
            : "Saisissez votre adresse e-mail pour voir le statut de votre inscription."}
        </Texte>
        {emailInitial === null ? (
          <>
            <SansScript sujet="L’affichage de votre inscription" />
            <Texte role="status" data-avec-script>
              Chargement…
            </Texte>
          </>
        ) : (
          <Recherche
            referenceInitiale={reference}
            emailInitial={emailInitial}
            erreurs={erreurs}
            enCours={enCours}
            libelle="Voir le statut"
            onErreurs={setErreurs}
            onRecherche={rechercher}
          />
        )}
      </div>
    );
  }

  if (etat === "paye") {
    return (
      <div className={styles.page}>
        <Confirmation
          genre={vue.genre}
          reference={vue.reference}
          montantFcfa={montantDe(vue)}
          statut="PAYE"
        />
      </div>
    );
  }

  const motif = motifEchec(etat, vue.paiements);
  const reglement = reglementPossible(modeSelonMontant(mode, vue.virementRequis));
  return (
    <div ref={racine} className={styles.page}>
      {/* Le titre dit le statut : la suite n’a pas à le répéter. */}
      <Tete titre={texteSituation(etat, reglement).titre} scene={SCENES_SITUATION[etat]}>
        <ReferenceTete reference={vue.reference} />
      </Tete>
      <div className={styles.suite}>
        {motif ? <Texte taille="s">{`Motif : ${motif}`}</Texte> : null}
        <Texte>{suiteRetour(etat, issue, reglement, vue.paiements)}</Texte>
      </div>

      {vue.statut === "EN_ATTENTE_PAIEMENT" ? (
        <BlocPaiement
          mode={mode}
          virementRequis={vue.virementRequis}
          genre={vue.genre}
          reference={vue.reference}
          email={consultation.email}
          montantFcfa={montantDe(vue)}
          libelleAction={libelleReprise(etat)}
          onStatut={(statut) => {
            focus.current = true;
            remplacer({ ...vue, statut });
          }}
        />
      ) : (
        <ListeFaits
          className={styles.faits}
          faits={[{ terme: "Montant", fait: formatFCFA(montantDe(vue)) }]}
        />
      )}

      <Actualiser erreurs={erreurs} enCours={enCours} onActualiser={actualiser} />

      {vue.statut === "ANNULE" ? (
        <Texte taille="s">
          <Link href="/contact" className={styles.lien}>
            Contacter le comité
          </Link>
        </Texte>
      ) : null}

      <div className={styles.liens}>
        <Capsule href="/inscription/suivi" className={styles.action}>
          Suivre mon inscription
        </Capsule>
      </div>
    </div>
  );
}
