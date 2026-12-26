"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { lireDossierMemorise, oublierDossier } from "@/components/inscription/commun/memoire";
import { SansScript } from "@/components/inscription/commun/SansScript";
import { ReferenceTete, Tete } from "@/components/inscription/commun/Tete";
import { BlocPaiement } from "@/components/inscription/paiement/BlocPaiement";
import { modeSelonMontant, reglementPossible, type ModePaiement } from "@/components/inscription/paiement/mode";
import { Capsule } from "@/components/ui/Capsule";
import { ListeFaits } from "@/components/ui/ListeFaits";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { formatFCFA } from "@/lib/format";
import type { VuePaiement } from "@/server/inscriptions/recherche";
import { LIBELLES_MOYEN_PAIEMENT } from "@/server/validation/constantes";

import { Actualiser, Statut } from "./Elements";
import {
  appliquerFormule,
  LIBELLES_HISTORIQUE,
  libelleReprise,
  montantDe,
  motifEchec,
  paiementsUtiles,
  SCENES_SITUATION,
  situation,
  texteSituation,
  type Identifiants,
} from "./logique";
import { Participants } from "./Participants";
import { Recherche } from "./Recherche";
import styles from "./Suivi.module.css";
import { useInscription } from "./useInscription";

function Historique({ paiements }: { paiements: VuePaiement[] }) {
  const utiles = paiementsUtiles(paiements);
  if (utiles.length === 0) return null;
  return (
    <section className={styles.pile}>
      <Titre niveau={2} taille="s">
        Paiements
      </Titre>
      <ul className={styles.lignes}>
        {utiles.map((paiement, rang) => (
          <li key={rang} className={styles.ligne} data-paiement={paiement.statut}>
            <Titre niveau={3} className={styles.nom}>{LIBELLES_HISTORIQUE[paiement.statut]}</Titre>
            <Texte taille="s" serre>
              {[
                new Date(paiement.date).toLocaleDateString("fr-FR"),
                paiement.moyen ? LIBELLES_MOYEN_PAIEMENT[paiement.moyen] : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </Texte>
            {paiement.referenceDeclaree ? (
              <Texte taille="s" serre>
                {`Référence déclarée : ${paiement.referenceDeclaree}`}
              </Texte>
            ) : null}
            {paiement.statut === "ECHOUE" && paiement.motifRefus ? (
              <Texte taille="s" serre>
                {`Motif : ${paiement.motifRefus}`}
              </Texte>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Suivi({ mode }: { mode: ModePaiement }) {
  const { consultation, erreurs, setErreurs, enCours, consulter, remplacer, fermer } =
    useInscription();
  // Tant que la mémoire de l’onglet n’est pas lue, on n’affiche pas un formulaire vide.
  const [restauration, setRestauration] = useState(true);
  const [depart, setDepart] = useState<Identifiants>({ reference: "", email: "" });
  const racine = useRef<HTMLDivElement>(null);
  const focus = useRef(false);
  const lancee = useRef(false);

  useEffect(() => {
    if (lancee.current) return;
    lancee.current = true;
    void (async () => {
      await Promise.resolve();
      const memoire = lireDossierMemorise();
      if (memoire) {
        setDepart(memoire);
        await consulter(memoire);
      }
      setRestauration(false);
    })();
  }, [consulter]);

  // Retour arrière depuis la page de paiement : l’écran restauré peut être périmé.
  const reference = consultation?.reference;
  const email = consultation?.email;
  useEffect(() => {
    if (!reference || !email) return;
    const reprendre = (evenement: PageTransitionEvent) => {
      if (evenement.persisted) void consulter({ reference, email });
    };
    window.addEventListener("pageshow", reprendre);
    return () => window.removeEventListener("pageshow", reprendre);
  }, [reference, email, consulter]);

  const vue = consultation?.vue;
  const ecran = restauration ? "restauration" : vue ? vue.statut : "recherche";

  useEffect(() => {
    if (!focus.current) return;
    focus.current = false;
    racine.current?.querySelector<HTMLElement>("h1")?.focus();
  }, [ecran]);

  const actualiser = useCallback(async () => {
    if (!reference || !email) return null;
    const statutAvant = consultation?.vue.statut;
    // Demandé avant la lecture : le rendu suivant peut précéder la suite de cette fonction.
    focus.current = true;
    const suivante = await consulter({ reference, email });
    if (!suivante || suivante.statut === statutAvant) focus.current = false;
    return suivante?.statut ?? null;
  }, [reference, email, consultation, consulter]);

  async function rechercher(identifiants: Identifiants) {
    setDepart(identifiants);
    focus.current = true;
    if (!(await consulter(identifiants))) focus.current = false;
  }

  function autre() {
    oublierDossier();
    setDepart({ reference: "", email: "" });
    focus.current = true;
    fermer();
  }

  const titre = !vue
    ? "Suivre mon inscription"
    : vue.genre === "club"
      ? "L’inscription de votre club"
      : "Votre inscription";
  const etat = vue ? situation(vue) : null;
  const aPayer = vue?.statut === "EN_ATTENTE_PAIEMENT";

  return (
    <div ref={racine} className={styles.page}>
      <Tete titre={titre} scene={etat ? SCENES_SITUATION[etat] : "singe"}>
        {vue ? (
          <ReferenceTete reference={vue.reference} />
        ) : restauration ? null : (
          <Texte serre>Votre référence et votre adresse e-mail suffisent.</Texte>
        )}
      </Tete>

      {restauration ? (
        <>
          <SansScript sujet="Le suivi de votre inscription" />
          <Texte role="status" data-avec-script>
            Chargement…
          </Texte>
        </>
      ) : !consultation || !vue || !etat ? (
        <Recherche
          referenceInitiale={depart.reference}
          emailInitial={depart.email}
          erreurs={erreurs}
          enCours={enCours}
          libelle="Retrouver mon inscription"
          onErreurs={setErreurs}
          onRecherche={rechercher}
        />
      ) : (
        <>
          <Statut
            statut={vue.statut}
            etat={etat}
            suite={
              texteSituation(etat, reglementPossible(modeSelonMontant(mode, vue.virementRequis)))
                .suite
            }
            motif={etat ? motifEchec(etat, vue.paiements) : null}
          />
          {aPayer ? (
            <BlocPaiement
              key={`paiement-${vue.reference}`}
              mode={mode}
              virementRequis={vue.virementRequis}
              auSuivi
              genre={vue.genre}
              reference={vue.reference}
              email={consultation.email}
              montantFcfa={montantDe(vue)}
              libelleAction={libelleReprise(etat)}
              onStatut={(statut) => {
                focus.current = true;
                remplacer({ ...vue, statut });
                // Relit l’historique ; en cas d’échec, le statut reçu reste affiché.
                void consulter(consultation);
              }}
            />
          ) : null}

          <ListeFaits
            className={styles.faits}
            faits={[
              // À payer : le bloc de paiement montre déjà le montant.
              ...(aPayer
                ? []
                : [
                    {
                      terme: vue.genre === "club" ? "Cotisation du club" : "Montant total",
                      fait: formatFCFA(montantDe(vue)),
                    },
                  ]),
              ...(vue.genre === "club"
                ? [
                    { terme: "Club", fait: vue.nomClub },
                    { terme: "Ville", fait: vue.ville },
                    { terme: "Contact", fait: `${vue.contactPrenoms} ${vue.contactNom}` },
                    {
                      terme: "Délégués estimés",
                      fait: vue.nombreDelegues ?? "Non précisé",
                    },
                  ]
                : [{ terme: "Payeur", fait: `${vue.payeurPrenoms} ${vue.payeurNom}` }]),
            ]}
          />

          {vue.genre === "dossier" ? (
            <Participants
              key={`participants-${vue.reference}`}
              vue={vue}
              email={consultation.email}
              onChangement={(id, formule, total) => {
                remplacer(appliquerFormule(vue, id, formule, total));
                // Le nouveau total peut changer le moyen de règlement : relu au serveur.
                void consulter(consultation);
              }}
            />
          ) : null}

          <Historique paiements={vue.paiements} />

          <Actualiser erreurs={erreurs} enCours={enCours} onActualiser={actualiser} />

          {vue.statut === "ANNULE" ? (
            <Texte taille="s">
              <Link href="/contact" className={styles.lien}>
                Contacter le comité
              </Link>
            </Texte>
          ) : null}

          <div className={styles.liens}>
            <Capsule couleur="lilas" icone="retour" className={styles.action} onClick={autre}>
              Consulter une autre inscription
            </Capsule>
          </div>
        </>
      )}
    </div>
  );
}
