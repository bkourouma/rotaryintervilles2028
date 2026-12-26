"use client";

import { useActionState, useState } from "react";

import { Pastille } from "@/components/ui/Capsule";
import capsule from "@/components/ui/Capsule.module.css";
import { ChoixCapsules } from "@/components/ui/ChoixCapsules";
import {
  ETAPES_SPONSOR,
  type EtapeSponsor,
  LIBELLES_ETAPE_SPONSOR,
} from "@/server/sponsors/constantes";

import depliant from "../../ConfirmationAction.module.css";
import { ETAT_INITIAL } from "../../etatFormulaire";
import { CorpsFormulaire } from "../../FormulaireAction";
import { soumettreEtape } from "./actionEtape";
import styles from "./ChangerEtape.module.css";

interface PropsChangerEtape {
  entrepriseId: string;
  nom: string;
  etape: EtapeSponsor;
  /** Page qui affiche la commande (avec `BandeauResultat`). */
  retour: string;
}

/** Changement d’étape explicite : dépliant natif, au clavier et sans JavaScript. */
export function ChangerEtape(props: PropsChangerEtape) {
  // Remonté à chaque nouvelle étape : le dépliant se referme après la réussite.
  return <Depliant key={props.etape} {...props} />;
}

function Depliant({ entrepriseId, nom, etape, retour }: PropsChangerEtape) {
  const ancre = `changer-etape-${entrepriseId}`;
  const [etat, soumettre, attente] = useActionState(
    soumettreEtape,
    ETAT_INITIAL,
    `${retour}#${ancre}`,
  );
  const refuse = etat.erreurs !== undefined;
  const [ouvert, setOuvert] = useState(refuse);

  return (
    <details
      name="changer-etape"
      open={refuse || undefined}
      onToggle={({ currentTarget }) => setOuvert(currentTarget.open)}
      className={depliant.depliant}
    >
      <summary
        id={ancre}
        className={[
          capsule.capsule,
          capsule.lilas,
          capsule.s,
          capsule.point,
          depliant.commande,
        ].join(" ")}
        data-actif={ouvert || undefined}
      >
        <span className={capsule.libelle}>
          Changer l’étape
          <span className="lecteur-seul"> de «&nbsp;{nom}&nbsp;»</span>
        </span>
        <Pastille icone="point" />
      </summary>
      <div className={`${depliant.panneau} ${styles.etape}`}>
        <CorpsFormulaire
          etat={etat}
          soumettre={soumettre}
          attente={attente}
          retour={retour}
          champs={{ entrepriseId }}
          saisies={[
            {
              nom: "motif",
              label: "Motif",
              aide: "Obligatoire pour « Refusé » et « Sans suite », 3 caractères au moins.",
              lignes: 3,
              maxLength: 500,
            },
          ]}
          envoyer="Enregistrer l’étape"
          enCours="Enregistrement…"
        >
          <ChoixCapsules
            key={etat.valeurs?.etape}
            legende="Nouvelle étape"
            name="etape"
            options={ETAPES_SPONSOR.filter((valeur) => valeur !== etape).map((valeur) => ({
              valeur,
              libelle: LIBELLES_ETAPE_SPONSOR[valeur],
            }))}
            defaultValue={etat.valeurs?.etape}
            requis
          />
          {etape === "CONFIRME" ? (
            <p>Si elle quitte «&nbsp;Confirmé&nbsp;», elle est retirée du site public.</p>
          ) : (
            <p data-pour="CONFIRME">
              <strong>Avant de confirmer&nbsp;:</strong> elle apparaîtra aussitôt sur le site
              public si son logo est enregistré et qu’elle n’a pas été retirée de l’affichage.
            </p>
          )}
        </CorpsFormulaire>
      </div>
    </details>
  );
}
