"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import { appelerAction } from "@/components/inscription/commun/appel";
import { focaliserPremiereErreur, messageChoix } from "@/components/inscription/commun/champs";
import { ErreurGenerale } from "@/components/inscription/commun/ErreurGenerale";
import { creerVerrou, regrouperErreurs } from "@/components/inscription/paiement/logique";
import { formulesProposees } from "@/components/inscription/parcours/etat";
import { detailFormule } from "@/components/inscription/parcours/presentation";
import { Capsule } from "@/components/ui/Capsule";
import { ChoixTuiles } from "@/components/ui/ChoixTuiles";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { formules } from "@/content/formules";
import { formatFCFA } from "@/lib/format";
import { changerFormule } from "@/server/actions/inscription";
import type { VueDossier, VueParticipant } from "@/server/inscriptions/recherche";
import type { Erreurs } from "@/server/types";
import {
  LIBELLES_CODE_FORMULE,
  LIBELLES_QUALITE,
  type CodeFormule,
} from "@/server/validation/constantes";

import { FORMULE_FIGEE } from "./logique";
import styles from "./Suivi.module.css";

type Changement = (participantId: string, formule: CodeFormule, montantTotalFcfa: number) => void;

function EditeurFormule({
  reference,
  email,
  participant,
  paiementOuvert,
  onEnregistre,
  onAnnuler,
}: {
  reference: string;
  email: string;
  participant: VueParticipant;
  paiementOuvert: boolean;
  onEnregistre: (formule: CodeFormule, montantTotalFcfa: number) => void;
  onAnnuler: () => void;
}) {
  const [erreurs, setErreurs] = useState<Erreurs>({});
  const [enCours, setEnCours] = useState(false);
  const [verrou] = useState(creerVerrou);
  const formulaire = useRef<HTMLFormElement>(null);
  const options = formulesProposees(participant.qualite).map((code) => {
    const formule = formules.find((f) => f.code === code)!;
    return {
      valeur: code,
      libelle: formule.libelle,
      tarif: formatFCFA(formule.tarifFcfa),
      detail: detailFormule(formule),
    };
  });

  useEffect(() => {
    formulaire.current?.querySelector<HTMLInputElement>("input:checked")?.focus();
  }, []);

  useEffect(() => {
    focaliserPremiereErreur(formulaire.current);
  }, [erreurs]);

  async function enregistrer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const formule = new FormData(evenement.currentTarget).get("formule") as CodeFormule | null;
    if (!formule) return;
    if (formule === participant.formule) return onAnnuler();
    if (!verrou.prendre()) return;
    setEnCours(true);
    setErreurs({});
    const resultat = await appelerAction(() =>
      changerFormule({ reference, email, participantId: participant.id, formule }),
    );
    verrou.rendre();
    setEnCours(false);
    if (resultat.ok) onEnregistre(formule, resultat.montantTotalFcfa);
    else setErreurs(regrouperErreurs(resultat.erreurs, ["formule"]));
  }

  return (
    <form
      ref={formulaire}
      method="post"
      className={styles.pile}
      onSubmit={enregistrer}
      noValidate
      aria-busy={enCours}
    >
      {paiementOuvert ? (
        <Texte taille="s">
          Un paiement est ouvert. Si vous avez déjà été débité, ne changez pas la formule.
        </Texte>
      ) : null}
      <ChoixTuiles
        legende={`Nouvelle formule de ${participant.prenoms} ${participant.nom}`}
        name="formule"
        defaultValue={participant.formule}
        options={options}
        erreur={messageChoix(erreurs, "formule", "formule", false)}
      />
      <ErreurGenerale erreurs={erreurs} />
      <p role="status" className="lecteur-seul">
        {enCours ? "Enregistrement de la formule…" : ""}
      </p>
      <div className={styles.liens}>
        <Capsule type="submit" couleur="terre" icone="coche" className={styles.action} aria-disabled={enCours}>
          {enCours ? "Un instant…" : "Enregistrer la formule"}
        </Capsule>
        <Capsule couleur="lilas" icone="croix" onClick={enCours ? undefined : onAnnuler}>
          Annuler
        </Capsule>
      </div>
    </form>
  );
}

/** Participants et formules ; la formule se change tant que le dossier reste à payer. */
export function Participants({
  vue,
  email,
  onChangement,
}: {
  vue: VueDossier;
  email: string;
  onChangement: Changement;
}) {
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [annonce, setAnnonce] = useState("");
  const liste = useRef<HTMLUListElement>(null);
  const aReprendre = useRef<string | null>(null);
  const modifiable = vue.statut === "EN_ATTENTE_PAIEMENT";
  const paiementOuvert = vue.paiements.some((p) => p.statut === "INITIE");

  // L’éditeur fermé, le focus revient au bouton qui l’a ouvert.
  useEffect(() => {
    if (ouvert !== null || aReprendre.current === null) return;
    liste.current
      ?.querySelector<HTMLElement>(`[data-participant="${aReprendre.current}"] button`)
      ?.focus();
    aReprendre.current = null;
  }, [ouvert]);

  function fermer(id: string) {
    aReprendre.current = id;
    setOuvert(null);
  }

  return (
    <section className={styles.pile}>
      <Titre niveau={2} taille="s">
        {vue.participants.length > 1 ? "Participants" : "Participant"}
      </Titre>
      {vue.statut === "EN_ATTENTE_PAIEMENT" ? (
        <Texte taille="s">Vous pouvez changer les formules tant que le dossier n’est pas payé.</Texte>
      ) : (
        <Texte taille="s">{FORMULE_FIGEE[vue.statut]}</Texte>
      )}
      <p role="status" className={annonce ? styles.annonce : "lecteur-seul"}>
        {annonce}
      </p>
      <ul ref={liste} className={styles.lignes}>
        {vue.participants.map((participant) => (
          <li
            key={participant.id}
            className={`${styles.ligne} ${ouvert === participant.id ? styles.edition : ""}`}
            data-participant={participant.id}
          >
            <Titre niveau={3} className={styles.nom}>{`${participant.prenoms} ${participant.nom}`}</Titre>
            <Texte taille="s" serre>
              {LIBELLES_QUALITE[participant.qualite]}
            </Texte>
            <Texte serre>
              {`${LIBELLES_CODE_FORMULE[participant.formule]} : ${formatFCFA(participant.tarifFcfa)}`}
            </Texte>
            {modifiable && ouvert === participant.id ? (
              <EditeurFormule
                reference={vue.reference}
                email={email}
                participant={participant}
                paiementOuvert={paiementOuvert}
                onAnnuler={() => fermer(participant.id)}
                onEnregistre={(formule, total) => {
                  fermer(participant.id);
                  setAnnonce(`Formule enregistrée. Nouveau total : ${formatFCFA(total)}.`);
                  onChangement(participant.id, formule, total);
                }}
              />
            ) : modifiable ? (
              <Capsule
                taille="s"
                className={styles.action}
                aria-label={`Changer la formule de ${participant.prenoms} ${participant.nom}`}
                onClick={() => {
                  setAnnonce("");
                  setOuvert(participant.id);
                }}
              >
                Changer la formule
              </Capsule>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
