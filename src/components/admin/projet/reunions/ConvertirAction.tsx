"use client";

import { useActionState, useState } from "react";

import { Pastille } from "@/components/ui/Capsule";
import capsule from "@/components/ui/Capsule.module.css";
import { Champ } from "@/components/ui/Champ";
import { ListeDeroulante, type OptionListe } from "@/components/ui/ListeDeroulante";
import { LIBELLES_PRIORITE_ACTIVITE, PRIORITES_ACTIVITE } from "@/server/projet/constantes";

import depliant from "../../ConfirmationAction.module.css";
import { ETAT_INITIAL } from "../../etatFormulaire";
import { CorpsFormulaire } from "../../FormulaireAction";
import type { EtatProjet } from "../socle/conclure";
import styles from "./Reunions.module.css";
import { soumettreConversion } from "./soumissions";

interface Props {
  action: {
    id: string;
    libelle: string;
    commission: string;
    responsable: string;
    echeance: string;
  };
  /** Commissions où ce compte peut créer l’activité. */
  commissions: readonly OptionListe[];
  comptes: readonly OptionListe[];
  retour: string;
}

export function ConvertirAction({ action, commissions, comptes, retour }: Props) {
  const ancre = `convertir-${action.id}`;
  const [etat, soumettre, attente] = useActionState(
    soumettreConversion,
    ETAT_INITIAL as EtatProjet,
    `${retour}#${ancre}`,
  );
  const refuse = etat.erreurs !== undefined;
  const [ouvert, setOuvert] = useState(refuse);
  const [suivi, setSuivi] = useState({ etat, version: 0 });
  if (suivi.etat !== etat) setSuivi({ etat, version: suivi.version + 1 });
  const v = (nom: string, defaut: string) => etat.valeurs?.[nom] ?? defaut;
  const commissionDonnee = commissions.some((c) => c.valeur === action.commission);

  return (
    <details
      name="convertir-action"
      open={refuse || undefined}
      onToggle={({ currentTarget }) => setOuvert(currentTarget.open)}
      className={depliant.depliant}
    >
      <summary
        id={ancre}
        className={[
          capsule.capsule,
          capsule.jaune,
          capsule.s,
          capsule.point,
          depliant.commande,
        ].join(" ")}
        data-actif={ouvert || undefined}
      >
        <span className={capsule.libelle}>
          Créer l’activité
          <span className="lecteur-seul"> à partir de « {action.libelle} »</span>
        </span>
        <Pastille icone="point" />
      </summary>
      <div className={depliant.panneau}>
        <CorpsFormulaire
          etat={etat}
          soumettre={soumettre}
          attente={attente}
          retour={retour}
          champs={{ actionId: action.id }}
          envoyer="Créer l’activité"
          enCours="Création…"
        >
          <div className={styles.champs} key={suivi.version}>
            <Champ
              name="titre"
              label="Titre de l’activité"
              required
              maxLength={150}
              defaultValue={v("titre", action.libelle)}
            />
            <ListeDeroulante
              name="commission"
              label="Commission"
              required
              options={commissions}
              defaultValue={v("commission", commissionDonnee ? action.commission : "")}
            />
            <ListeDeroulante
              name="responsableId"
              label="Responsable"
              invite="Personne pour l’instant"
              options={comptes}
              defaultValue={v("responsableId", action.responsable)}
            />
            <div className={styles.paire}>
              <Champ
                type="date"
                name="echeance"
                label="Échéance"
                defaultValue={v("echeance", action.echeance)}
              />
              <ListeDeroulante
                name="priorite"
                label="Priorité"
                invite={null}
                options={PRIORITES_ACTIVITE.map((p) => ({
                  valeur: p,
                  libelle: LIBELLES_PRIORITE_ACTIVITE[p],
                }))}
                defaultValue={v("priorite", "NORMALE")}
              />
            </div>
          </div>
        </CorpsFormulaire>
      </div>
    </details>
  );
}
