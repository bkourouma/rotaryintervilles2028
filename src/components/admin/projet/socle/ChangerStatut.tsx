"use client";

import { useActionState, useState } from "react";

import { Pastille } from "@/components/ui/Capsule";
import capsule from "@/components/ui/Capsule.module.css";
import { ChoixCapsules } from "@/components/ui/ChoixCapsules";
import { estClos, LIBELLES_STATUT_ACTIVITE, type StatutActivite } from "@/server/projet/constantes";

import depliant from "../../ConfirmationAction.module.css";
import { ETAT_INITIAL } from "../../etatFormulaire";
import { CorpsFormulaire } from "../../FormulaireAction";
import styles from "./ChangerStatut.module.css";
import { soumettreStatut } from "./soumissionsStatut";

interface PropsChangerStatut {
  activite: { id: string; titre: string; statut: StatutActivite };
  /** `statutsPermis(profil, activite)`, calculé côté serveur. Vide : rien n’est rendu. */
  permis: readonly StatutActivite[];
  /** Page qui affiche la commande (avec `BandeauResultat`). */
  retour: string;
  /** À donner si la même activité paraît deux fois dans la page. */
  ancre?: string;
}

/** Changement de statut explicite : dépliant natif, au clavier et sans JavaScript. */
export function ChangerStatut(props: PropsChangerStatut) {
  if (props.permis.length === 0) return null;
  // Remonté à chaque nouveau statut : le dépliant se referme après la réussite.
  return <Depliant key={props.activite.statut} {...props} />;
}

function Depliant({
  activite,
  permis,
  retour,
  ancre = `statut-${activite.id}`,
}: PropsChangerStatut) {
  const [etat, soumettre, attente] = useActionState(
    soumettreStatut,
    ETAT_INITIAL,
    `${retour}#${ancre}`,
  );
  const refuse = etat.erreurs !== undefined;
  const [ouvert, setOuvert] = useState(refuse);

  return (
    <details
      name="changer-statut"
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
          Changer le statut
          <span className="lecteur-seul"> de « {activite.titre} »</span>
        </span>
        <Pastille icone="point" />
      </summary>
      <div className={`${depliant.panneau} ${styles.statut}`}>
        <CorpsFormulaire
          etat={etat}
          soumettre={soumettre}
          attente={attente}
          retour={retour}
          champs={{ id: activite.id }}
          saisies={
            permis.includes("BLOQUEE")
              ? [
                  {
                    nom: "motifBlocage",
                    label: "Motif du blocage",
                    aide: "Obligatoire pour « Bloquée », 3 caractères au moins.",
                    lignes: 3,
                    maxLength: 500,
                  },
                ]
              : []
          }
          envoyer="Enregistrer le statut"
          enCours="Enregistrement…"
        >
          {estClos(activite.statut) ? (
            <p>Cette activité est close. Lui donner un statut ouvert la rouvre.</p>
          ) : null}
          <ChoixCapsules
            key={etat.valeurs?.statut}
            legende="Nouveau statut"
            name="statut"
            options={permis.map((statut) => ({
              valeur: statut,
              libelle: LIBELLES_STATUT_ACTIVITE[statut],
            }))}
            defaultValue={etat.valeurs?.statut}
            requis
          />
          {permis.includes("TERMINEE") ? (
            <p data-pour="TERMINEE">
              «&nbsp;Terminée&nbsp;» clôt l’activité&nbsp;: elle ne compte plus en retard et n’est plus
              rappelée.
            </p>
          ) : null}
          {permis.includes("ANNULEE") ? (
            <p data-pour="ANNULEE">
              «&nbsp;Annulée&nbsp;» clôt l’activité sans la réaliser&nbsp;: elle reste consultable, mais sort
              de l’avancement et des rappels.
            </p>
          ) : null}
        </CorpsFormulaire>
      </div>
    </details>
  );
}
