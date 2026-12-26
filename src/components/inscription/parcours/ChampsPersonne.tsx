import { AccordInformation } from "@/components/inscription/commun/AccordInformation";
import { messageChoix, messageErreur } from "@/components/inscription/commun/champs";
import { Champ } from "@/components/ui/Champ";
import { ChoixCapsules } from "@/components/ui/ChoixCapsules";
import type { Erreurs } from "@/server/types";
import { LIBELLES_QUALITE, QUALITES, type Qualite } from "@/server/validation/constantes";

import type { ChampIdentite, Identite, ParticipantSaisie } from "./etat";
import styles from "./Parcours.module.css";

const OPTIONS_QUALITE = QUALITES.map((valeur) => ({
  valeur,
  libelle: LIBELLES_QUALITE[valeur],
}));

interface PropsIdentite {
  /** « payeur » ou « participants.N » : préfixe des clés d’erreur. */
  prefixe: string;
  identite: Identite;
  erreurs: Erreurs;
  /** La personne qui tient le téléphone : ses propres coordonnées sont proposées. */
  soi: boolean;
  surChange: (champ: ChampIdentite, valeur: string) => void;
  surAccord: (valeur: boolean) => void;
}

export function ChampsIdentite({
  prefixe,
  identite,
  erreurs,
  soi,
  surChange,
  surAccord,
}: PropsIdentite) {
  const relier = (champ: ChampIdentite, remplissage: string) => ({
    name: `${prefixe}.${champ}`,
    value: identite[champ],
    erreur: messageErreur(erreurs, `${prefixe}.${champ}`),
    autoComplete: soi ? remplissage : "off",
    "aria-required": true,
    onChange: (evenement: { target: { value: string } }) =>
      surChange(champ, evenement.target.value),
  });

  return (
    <>
      <div className={styles.paire}>
        <Champ
          label="Nom"
          {...relier("nom", "family-name")}
          autoCapitalize="words"
          spellCheck={false}
          maxLength={80}
        />
        <Champ
          label="Prénoms"
          {...relier("prenoms", "given-name")}
          autoCapitalize="words"
          spellCheck={false}
          maxLength={120}
        />
      </div>
      <Champ
        label="Adresse e-mail"
        {...relier("email", "email")}
        type="email"
        inputMode="email"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        maxLength={254}
      />
      <Champ
        label="Téléphone"
        {...relier("telephone", "tel")}
        type="tel"
        inputMode="tel"
        aide="Côte d’Ivoire (+225) : les 10 chiffres suffisent. Autre pays : commencez par + et l’indicatif."
        maxLength={30}
      />
      <AccordInformation
        name={`${prefixe}.accordInformation`}
        pour={soi ? "soi" : "tiers"}
        coche={identite.accordInformation}
        surChange={surAccord}
      />
    </>
  );
}

interface PropsRotary {
  prefixe: string;
  participant: ParticipantSaisie;
  erreurs: Erreurs;
  soi: boolean;
  surChange: (champ: "qualite" | "club" | "fonctionClub", valeur: string) => void;
}

export function ChampsRotary({ prefixe, participant, erreurs, soi, surChange }: PropsRotary) {
  const accompagne = participant.qualite === "CONJOINT" || participant.qualite === "INVITE";
  return (
    <>
      <ChoixCapsules
        legende="Qualité"
        name={`${participant.cle}.qualite`}
        options={OPTIONS_QUALITE}
        defaultValue={participant.qualite}
        erreur={messageChoix(erreurs, `${prefixe}.qualite`, "qualite", soi)}
        onChange={(evenement) =>
          surChange(
            "qualite",
            (evenement.target as unknown as HTMLInputElement).value as Qualite,
          )
        }
      />
      <div className={styles.paire}>
        <Champ
          label="Club"
          name={`${prefixe}.club`}
          value={participant.club}
          erreur={messageErreur(erreurs, `${prefixe}.club`)}
          aide={
            accompagne ? "Le club de la personne accompagnée." : "Son nom, tel que vous l’écrivez."
          }
          autoComplete={soi ? "organization" : "off"}
          aria-required
          maxLength={120}
          onChange={(evenement) => surChange("club", evenement.target.value)}
        />
        <Champ
          label="Fonction au club"
          name={`${prefixe}.fonctionClub`}
          value={participant.fonctionClub}
          erreur={messageErreur(erreurs, `${prefixe}.fonctionClub`)}
          aide="Facultatif."
          autoComplete={soi ? "organization-title" : "off"}
          maxLength={80}
          onChange={(evenement) => surChange("fonctionClub", evenement.target.value)}
        />
      </div>
    </>
  );
}
