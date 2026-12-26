import { messageChoix, messageErreur } from "@/components/inscription/commun/champs";
import { insecable } from "@/components/inscription/commun/insecable";
import { Capsule } from "@/components/ui/Capsule";
import { ChoixCapsules } from "@/components/ui/ChoixCapsules";
import { ListeDeroulante } from "@/components/ui/ListeDeroulante";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import { ZoneTexte } from "@/components/ui/ZoneTexte";
import { navettes, priseEnCharge } from "@/content/hebergement";
import {
  HEBERGEMENTS,
  JOURS_ARRIVEE,
  LIBELLES_HEBERGEMENT,
  LIBELLES_JOUR_ARRIVEE,
  LIBELLES_MODE_TRANSPORT,
  LIBELLES_TAILLE_TSHIRT,
  MODES_TRANSPORT,
  TAILLES_TSHIRT,
  type TailleTshirt,
} from "@/server/validation/constantes";

import type { PropsEtape } from "./champsEtape";
import {
  CHAMPS_SEJOUR_PARTAGES,
  participantsInscrits,
  validerEtape,
  type ParticipantSaisie,
} from "./etat";
import { Fiche, Fiches } from "./Fiche";
import styles from "./Parcours.module.css";
import { PersonneSuivante } from "./PersonneSuivante";
import { nomPersonne, rangsEnErreur, resumeSejour, sortieAvantArrivee } from "./presentation";

function enOptions<T extends string>(valeurs: readonly T[], libelles: Record<T, string>) {
  return valeurs.map((valeur) => ({ valeur, libelle: libelles[valeur] }));
}

const TAILLES = enOptions(TAILLES_TSHIRT, LIBELLES_TAILLE_TSHIRT);
const JOURS = enOptions(JOURS_ARRIVEE, LIBELLES_JOUR_ARRIVEE);
const TRANSPORTS = enOptions(MODES_TRANSPORT, LIBELLES_MODE_TRANSPORT);
const LOGEMENTS = enOptions(HEBERGEMENTS, LIBELLES_HEBERGEMENT);
const ACTIVITES = [
  { valeur: "besoinNavette", libelle: "Besoin de la navette" },
  { valeur: "sortieAgroforesterie", libelle: "Sortie agroforesterie, jeudi" },
  { valeur: "apresMidiBogats", libelle: "Après-midi à Bogats Beach, samedi" },
] as const;

type Changer = (champs: Partial<Omit<ParticipantSaisie, "cle">>) => void;

export function EtapeSejour(props: PropsEtape) {
  const { saisie, erreurs, modifier } = props;
  const changer =
    (cle: string, rang: number): Changer =>
    (champs) =>
      modifier(
        { type: "modifierParticipant", cle, champs },
        Object.keys(champs).map((champ) => `participants.${rang}.${champ}`),
      );

  if (saisie.type === "GROUPE") return <SejourGroupe {...props} changer={changer} />;

  const personne = saisie.participants[0];
  const surChange = changer(personne.cle, 0);
  return (
    <>
      <Sejour participant={personne} rang={0} erreurs={erreurs} surChange={surChange} soi />
      <ChoixCapsules
        legende={insecable("Taille de t-shirt")}
        name={`${personne.cle}.tailleTshirt`}
        aide={insecable("Le t-shirt fait partie du kit du participant.")}
        options={TAILLES}
        defaultValue={personne.tailleTshirt}
        erreur={messageChoix(erreurs, "participants.0.tailleTshirt", "tailleTshirt")}
        onChange={(evenement) =>
          surChange({
            tailleTshirt: (evenement.target as unknown as HTMLInputElement).value as TailleTshirt,
          })
        }
      />
      <Restrictions participant={personne} rang={0} erreurs={erreurs} surChange={surChange} />
    </>
  );
}

type PropsBloc = {
  participant: ParticipantSaisie;
  rang: number;
  erreurs: PropsEtape["erreurs"];
  surChange: Changer;
};

function Sejour({
  participant,
  rang,
  erreurs,
  surChange,
  soi = false,
}: PropsBloc & { soi?: boolean }) {
  const choix = (champ: "jourArrivee" | "modeTransport" | "hebergement") => ({
    name: `${participant.cle}.${champ}`,
    defaultValue: participant[champ],
    erreur: messageChoix(erreurs, `participants.${rang}.${champ}`, champ, soi),
    onChange: (evenement: { target: EventTarget }) =>
      surChange({ [champ]: (evenement.target as HTMLInputElement).value }),
  });
  return (
    <>
      <ChoixCapsules legende="Jour d’arrivée" options={JOURS} {...choix("jourArrivee")} />
      <ChoixCapsules legende="Transport" options={TRANSPORTS} {...choix("modeTransport")} />
      <ChoixCapsules
        legende="Hébergement prévu"
        aide={priseEnCharge}
        options={LOGEMENTS}
        {...choix("hebergement")}
      />
      <div className={styles.groupe}>
        <ChoixCapsules
          type="checkbox"
          legende="Navette et sorties (facultatif)"
          aide={`Navette : ${navettes[0].toLowerCase()}${navettes.slice(1)}`}
          name={`${participant.cle}.activites`}
          options={ACTIVITES}
          defaultValue={ACTIVITES.map(({ valeur }) => valeur).filter((v) => participant[v])}
          onChange={(evenement) => {
            const { value, checked } = evenement.target as unknown as HTMLInputElement;
            surChange({ [value]: checked });
          }}
        />
        <p role="status" className={styles.rappel}>
          {sortieAvantArrivee(participant)
            ? "La sortie agroforesterie a lieu le jeudi, avant le jour d’arrivée choisi."
            : ""}
        </p>
      </div>
    </>
  );
}

function Restrictions({ participant, rang, erreurs, surChange }: PropsBloc) {
  return (
    <ZoneTexte
      label="Restrictions alimentaires"
      name={`participants.${rang}.restrictionsAlimentaires`}
      rows={2}
      maxLength={300}
      autoComplete="off"
      aide="Facultatif. Allergies, régime…"
      value={participant.restrictionsAlimentaires}
      erreur={messageErreur(erreurs, `participants.${rang}.restrictionsAlimentaires`)}
      onChange={(evenement) => surChange({ restrictionsAlimentaires: evenement.target.value })}
    />
  );
}

function SejourGroupe({
  saisie,
  erreurs,
  modifier,
  annoncer,
  ouverte,
  ouvrir,
  deplier,
  changer,
}: PropsEtape & { changer: (cle: string, rang: number) => Changer }) {
  const inscrits = participantsInscrits(saisie);
  const enErreur = rangsEnErreur(erreurs);
  const incomplets = rangsEnErreur(validerEtape(saisie, 4));

  function reprendrePourTous(personne: ParticipantSaisie) {
    modifier(
      { type: "appliquerSejour", cle: personne.cle },
      inscrits.flatMap((_, rang) =>
        CHAMPS_SEJOUR_PARTAGES.map((champ) => `participants.${rang}.${champ}`),
      ),
    );
    annoncer("Séjour repris pour tout le groupe.");
  }

  return (
    <>
      <section className={styles.section} aria-labelledby="titre-sejours">
        <div className={styles.titreSection}>
          <Titre niveau={2} taille="s" id="titre-sejours">
            Arrivée et logement
          </Titre>
          <Texte taille="s">
            Vous voyagez ensemble ? Remplissez une fiche, puis touchez « Pour tous ».
          </Texte>
        </div>
        <Fiches>
          {inscrits.map((personne, rang) => (
            <Fiche
              key={personne.cle}
              cle={personne.cle}
              numero={rang + 1}
              nom={nomPersonne(personne, `Participant ${rang + 1}`)}
              detail={resumeSejour(personne)}
              etat={
                enErreur.has(rang) ? "aCorriger" : incomplets.has(rang) ? "aCompleter" : "complete"
              }
              ouverte={ouverte === personne.cle}
              surBascule={() => (ouverte === personne.cle ? deplier(null) : ouvrir(personne.cle))}
            >
              <Sejour
                participant={personne}
                rang={rang}
                erreurs={erreurs}
                surChange={changer(personne.cle, rang)}
              />
              <Restrictions
                participant={personne}
                rang={rang}
                erreurs={erreurs}
                surChange={changer(personne.cle, rang)}
              />
              <div className={styles.suite}>
                <PersonneSuivante saisie={saisie} rang={rang} ouvrir={ouvrir} />
                <Capsule
                  couleur="terre"
                  taille="s"
                  icone="coche"
                  aria-describedby={`${personne.cle}-reprise`}
                  onClick={() => reprendrePourTous(personne)}
                >
                  Pour tous
                </Capsule>
              </div>
              <Texte taille="s" id={`${personne.cle}-reprise`}>
                « Pour tous » recopie l’arrivée, le transport, l’hébergement, la navette et les
                sorties, à la place de ce qui est déjà saisi. Les restrictions alimentaires restent
                propres à chacun.
              </Texte>
            </Fiche>
          ))}
        </Fiches>
      </section>

      <section className={styles.section} aria-labelledby="titre-tailles">
        <div className={styles.titreSection}>
          <Titre niveau={2} taille="s" id="titre-tailles">
            {insecable("Tailles de t-shirt")}
          </Titre>
          <Texte taille="s">
            {insecable("Le t-shirt fait partie du kit de chaque participant.")}
          </Texte>
        </div>
        <div className={styles.tailles}>
          {inscrits.map((personne, rang) => (
            <ListeDeroulante
              key={personne.cle}
              label={nomPersonne(personne, `Participant ${rang + 1}`)}
              name={`participants.${rang}.tailleTshirt`}
              invite="Taille"
              options={TAILLES}
              value={personne.tailleTshirt}
              aria-required
              erreur={messageChoix(
                erreurs,
                `participants.${rang}.tailleTshirt`,
                "tailleTshirt",
                false,
              )}
              onChange={(evenement) =>
                changer(
                  personne.cle,
                  rang,
                )({ tailleTshirt: evenement.target.value as TailleTshirt | "" })
              }
            />
          ))}
        </div>
      </section>
    </>
  );
}
