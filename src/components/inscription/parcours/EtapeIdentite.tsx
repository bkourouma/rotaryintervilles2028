"use client";

import { useEffect, useRef, useState } from "react";

import { Capsule } from "@/components/ui/Capsule";
import { ChoixCapsules } from "@/components/ui/ChoixCapsules";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { PARTICIPANTS_MAX_GROUPE } from "@/server/validation/inscription";

import { ChampsIdentite, ChampsRotary } from "./ChampsPersonne";
import type { PropsEtape } from "./champsEtape";
import {
  participantEstPayeur,
  peutAjouter,
  peutRetirer,
  validerEtape,
  type ParticipantSaisie,
} from "./etat";
import { Fiche, Fiches } from "./Fiche";
import styles from "./Parcours.module.css";
import { PersonneSuivante } from "./PersonneSuivante";
import { nomPersonne, rangsEnErreur, resumeQualite } from "./presentation";

export function EtapeIdentite(props: PropsEtape) {
  const { saisie, erreurs, modifier } = props;
  if (saisie.type === "GROUPE") return <IdentiteGroupe {...props} />;

  const personne = saisie.participants[0];
  return (
    <>
      <ChampsIdentite
        prefixe="participants.0"
        identite={personne}
        erreurs={erreurs}
        soi
        surChange={(champ, valeur) =>
          modifier(
            { type: "modifierParticipant", cle: personne.cle, champs: { [champ]: valeur } },
            [`participants.0.${champ}`],
          )
        }
        surAccord={(accordInformation) =>
          modifier({
            type: "modifierParticipant",
            cle: personne.cle,
            champs: { accordInformation },
          })
        }
      />
      <Rotary {...props} participant={personne} rang={0} soi />
    </>
  );
}

function Rotary({
  participant,
  rang,
  soi,
  erreurs,
  modifier,
}: PropsEtape & { participant: ParticipantSaisie; rang: number; soi: boolean }) {
  return (
    <ChampsRotary
      prefixe={`participants.${rang}`}
      participant={participant}
      erreurs={erreurs}
      soi={soi}
      surChange={(champ, valeur) =>
        modifier(
          { type: "modifierParticipant", cle: participant.cle, champs: { [champ]: valeur } },
          [`participants.${rang}.${champ}`],
        )
      }
    />
  );
}

function IdentiteGroupe(props: PropsEtape) {
  const { saisie, erreurs, modifier, reorganiser, ouverte, ouvrir, deplier } = props;
  const enErreur = rangsEnErreur(erreurs);
  const incomplets = rangsEnErreur(validerEtape(saisie, 2));
  const total = saisie.participants.length;
  // Groupe complet : prendre part effacerait la première personne de la liste.
  const sansPlace = !saisie.payeurParticipe && !peutAjouter(saisie);

  function ajouter() {
    reorganiser(
      { type: "ajouterParticipant" },
      `Personne ajoutée. Le groupe compte ${total + 1} personnes.`,
    );
    // Même clé que celle donnée par le réducteur à la personne ajoutée.
    ouvrir(`p${saisie.prochaineCle}`);
  }

  function changerParticipation(participe: boolean) {
    const premier = saisie.participants[0];
    reorganiser(
      { type: "definirPayeurParticipe", valeur: participe },
      participe
        ? "Vous faites partie du groupe."
        : "Vous ne participez pas : complétez ou retirez la première personne de la liste.",
    );
    // Sans défilement ni focus : la personne reste sur la case qu’elle vient de toucher.
    if (!participe) deplier(premier.cle);
  }

  return (
    <>
      <section className={styles.section} aria-labelledby="titre-payeur">
        <div className={styles.titreSection}>
          <Titre niveau={2} taille="s" id="titre-payeur">
            Vous, qui payez
          </Titre>
          <Texte taille="s">Vous réglez pour tout le groupe et gardez la référence.</Texte>
        </div>
        <ChampsIdentite
          prefixe="payeur"
          identite={saisie.payeur}
          erreurs={erreurs}
          soi
          surChange={(champ, valeur) =>
            modifier({ type: "modifierPayeur", champ, valeur }, [`payeur.${champ}`])
          }
          surAccord={(valeur) => modifier({ type: "definirAccordPayeur", valeur })}
        />
        <ChoixCapsules
          type="checkbox"
          legende="Votre participation"
          name="payeurParticipe"
          options={[
            {
              valeur: "oui",
              libelle: "Je participe aussi à l’événement",
              disabled: sansPlace,
            },
          ]}
          aide={sansPlace ? "Le groupe est complet : retirez une personne pour participer." : undefined}
          defaultValue={saisie.payeurParticipe ? ["oui"] : []}
          onChange={(evenement) =>
            changerParticipation((evenement.target as unknown as HTMLInputElement).checked)
          }
        />
        {saisie.payeurParticipe ? (
          <Rotary {...props} participant={saisie.participants[0]} rang={0} soi />
        ) : null}
      </section>

      <section className={styles.section} aria-labelledby="titre-groupe">
        <div className={styles.titreSection}>
          <Titre niveau={2} taille="s" id="titre-groupe" tabIndex={-1}>
            {saisie.payeurParticipe ? "Avec vous" : "Les participants"}
          </Titre>
          <Texte taille="s">
            {saisie.payeurParticipe
              ? `Le groupe compte ${total} personnes, vous compris.`
              : `Le groupe compte ${total} personnes.`}
          </Texte>
        </div>
        <Fiches>
          {saisie.participants.map((personne, rang) =>
            participantEstPayeur(saisie, personne.cle) ? null : (
              <Fiche
                key={personne.cle}
                cle={personne.cle}
                numero={rang + 1}
                nom={nomPersonne(personne, `Participant ${rang + 1}`)}
                detail={resumeQualite(personne)}
                etat={
                  enErreur.has(rang)
                    ? "aCorriger"
                    : incomplets.has(rang)
                      ? "aCompleter"
                      : "complete"
                }
                ouverte={ouverte === personne.cle}
                surBascule={() => (ouverte === personne.cle ? deplier(null) : ouvrir(personne.cle))}
              >
                <ChampsIdentite
                  prefixe={`participants.${rang}`}
                  identite={personne}
                  erreurs={erreurs}
                  soi={false}
                  surChange={(champ, valeur) =>
                    modifier(
                      {
                        type: "modifierParticipant",
                        cle: personne.cle,
                        champs: { [champ]: valeur },
                      },
                      [`participants.${rang}.${champ}`],
                    )
                  }
                  surAccord={(accordInformation) =>
                    modifier({
                      type: "modifierParticipant",
                      cle: personne.cle,
                      champs: { accordInformation },
                    })
                  }
                />
                <Rotary {...props} participant={personne} rang={rang} soi={false} />
                <div className={styles.suite}>
                  <PersonneSuivante saisie={saisie} rang={rang} ouvrir={ouvrir} />
                </div>
                {peutRetirer(saisie, personne.cle) ? (
                  <Retrait
                    nom={nomPersonne(personne, `Participant ${rang + 1}`)}
                    surRetrait={() => {
                      reorganiser(
                        { type: "retirerParticipant", cle: personne.cle },
                        `Personne retirée. Le groupe compte ${total - 1} personnes.`,
                      );
                      deplier(null);
                      document.getElementById("titre-groupe")?.focus();
                    }}
                  />
                ) : (
                  <Texte taille="s">Un groupe compte au moins 2 personnes.</Texte>
                )}
              </Fiche>
            ),
          )}
        </Fiches>
        {peutAjouter(saisie) ? (
          <Capsule couleur="terre" icone="croix" className={styles.ajouter} onClick={ajouter}>
            Ajouter une personne
          </Capsule>
        ) : (
          <Texte taille="s">
            {`Le groupe est complet : ${PARTICIPANTS_MAX_GROUPE} personnes au plus.`}
          </Texte>
        )}
      </section>
    </>
  );
}

/** Retrait en deux temps, sur place : une saisie complète ne part pas sur un geste malheureux. */
function Retrait({ nom, surRetrait }: { nom: string; surRetrait: () => void }) {
  const [demande, setDemande] = useState(false);
  const bloc = useRef<HTMLDivElement>(null);
  const touche = useRef(false);

  // Le bouton touché disparaît : le focus passe à celui qui prend sa place.
  useEffect(() => {
    if (touche.current) bloc.current?.querySelector("button")?.focus();
  }, [demande]);

  function demander(valeur: boolean) {
    touche.current = true;
    setDemande(valeur);
  }

  return (
    <div ref={bloc} className={styles.retrait}>
      {demande ? (
        <>
          <Texte id="retrait-question">{`Retirer ${nom} du groupe ?`}</Texte>
          <Capsule
            couleur="lilas"
            taille="s"
            icone="retour"
            aria-describedby="retrait-question"
            onClick={() => demander(false)}
          >
            Garder
          </Capsule>
          <Capsule couleur="corail" taille="s" icone="croix" onClick={surRetrait}>
            Retirer
          </Capsule>
        </>
      ) : (
        <Capsule couleur="lilas" taille="s" icone="croix" onClick={() => demander(true)}>
          Retirer cette personne
        </Capsule>
      )}
    </div>
  );
}
