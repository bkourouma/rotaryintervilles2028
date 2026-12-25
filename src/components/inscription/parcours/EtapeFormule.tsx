import { messageChoix } from "@/components/inscription/commun/champs";
import { insecable } from "@/components/inscription/commun/insecable";
import { Capsule } from "@/components/ui/Capsule";
import { ChoixTuiles } from "@/components/ui/ChoixTuiles";
import { Texte } from "@/components/ui/Texte";
import { formules, inclusionsCommunes } from "@/content/formules";
import { formatFCFA } from "@/lib/format";
import type { Erreurs } from "@/server/types";
import { LIBELLES_CODE_FORMULE, type CodeFormule } from "@/server/validation/constantes";

import type { PropsEtape } from "./champsEtape";
import {
  formulesProposees,
  participantsInscrits,
  validerEtape,
  type ParticipantSaisie,
} from "./etat";
import { Fiche, Fiches } from "./Fiche";
import styles from "./Parcours.module.css";
import { PersonneSuivante } from "./PersonneSuivante";
import { detailFormule, formulePourTous, nomPersonne, rangsEnErreur } from "./presentation";

export function EtapeFormule(props: PropsEtape) {
  const { saisie, erreurs, modifier } = props;
  const inscrits = participantsInscrits(saisie);
  const choisir = (participant: ParticipantSaisie, rang: number) => (formule: CodeFormule) =>
    modifier(
      { type: "modifierParticipant", cle: participant.cle, champs: { formule } },
      [`participants.${rang}.formule`],
    );

  return (
    <>
      {saisie.type === "GROUPE" ? (
        <FormulesGroupe {...props} choisir={choisir} />
      ) : (
        <Tuiles
          participant={inscrits[0]}
          rang={0}
          erreurs={erreurs}
          legende="Je choisis ma formule"
          soi
          surChange={choisir(inscrits[0], 0)}
        />
      )}
      <Texte>{insecable(`Avec toutes les formules : ${inclusionsCommunes.join(" + ")}.`)}</Texte>
    </>
  );
}

function Tuiles({
  participant,
  rang,
  erreurs,
  legende,
  soi = false,
  surChange,
}: {
  participant: ParticipantSaisie;
  rang: number;
  erreurs: Erreurs;
  legende: string;
  soi?: boolean;
  surChange: (formule: CodeFormule) => void;
}) {
  const proposees = formulesProposees(participant.qualite);
  return (
    <ChoixTuiles
      legende={legende}
      name={`${participant.cle}.formule`}
      defaultValue={participant.formule}
      erreur={messageChoix(erreurs, `participants.${rang}.formule`, "formule", soi)}
      options={formules
        .filter(({ code }) => proposees.includes(code))
        .map((formule) => ({
          valeur: formule.code,
          libelle: formule.libelle,
          tarif: formatFCFA(formule.tarifFcfa),
          detail: detailFormule(formule),
        }))}
      onChange={(evenement) =>
        surChange((evenement.target as unknown as HTMLInputElement).value as CodeFormule)
      }
    />
  );
}

function FormulesGroupe({
  saisie,
  erreurs,
  modifier,
  annoncer,
  ouverte,
  ouvrir,
  deplier,
  choisir,
}: PropsEtape & {
  choisir: (participant: ParticipantSaisie, rang: number) => (formule: CodeFormule) => void;
}) {
  const enErreur = rangsEnErreur(erreurs);
  const incomplets = rangsEnErreur(validerEtape(saisie, 3));

  function donnerATous(formule: CodeFormule) {
    const actions = formulePourTous(saisie, formule);
    modifier(
      actions,
      saisie.participants.map((_, rang) => `participants.${rang}.formule`),
    );
    annoncer(`${LIBELLES_CODE_FORMULE[formule]} : formule donnée au groupe.`);
  }

  return (
    <Fiches>
      {participantsInscrits(saisie).map((personne, rang) => {
        const formule = formules.find(({ code }) => code === personne.formule);
        const reste = personne.formule ? formulePourTous(saisie, personne.formule).length : 0;
        return (
          <Fiche
            key={personne.cle}
            cle={personne.cle}
            numero={rang + 1}
            nom={nomPersonne(personne, `Participant ${rang + 1}`)}
            detail={formule ? `${formule.libelle} · ${formatFCFA(formule.tarifFcfa)}` : null}
            etat={
              enErreur.has(rang) ? "aCorriger" : incomplets.has(rang) ? "aCompleter" : "complete"
            }
            ouverte={ouverte === personne.cle}
            surBascule={() => (ouverte === personne.cle ? deplier(null) : ouvrir(personne.cle))}
          >
            <Tuiles
              participant={personne}
              rang={rang}
              erreurs={erreurs}
              legende="Sa formule"
              surChange={choisir(personne, rang)}
            />
            <div className={styles.suite}>
              <PersonneSuivante saisie={saisie} rang={rang} ouvrir={ouvrir} />
              {personne.formule && reste > 0 ? (
                <Capsule
                  couleur="terre"
                  taille="s"
                  icone="coche"
                  onClick={() => donnerATous(personne.formule as CodeFormule)}
                >
                  {personne.formule === "ROTARACT" ? "Pour tous les Rotaractiens" : "Pour tous"}
                </Capsule>
              ) : null}
            </div>
          </Fiche>
        );
      })}
    </Fiches>
  );
}
