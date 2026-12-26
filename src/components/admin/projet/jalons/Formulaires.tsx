"use client";

import { type ReactNode, useActionState, useMemo, useState } from "react";

import { type CouleurCapsule, Pastille } from "@/components/ui/Capsule";
import capsule from "@/components/ui/Capsule.module.css";
import { Champ } from "@/components/ui/Champ";
import { ChoixCapsules } from "@/components/ui/ChoixCapsules";
import { ListeDeroulante, type OptionListe } from "@/components/ui/ListeDeroulante";
import { ZoneTexte } from "@/components/ui/ZoneTexte";
import {
  LIBELLES_PRECISION_ECHEANCE,
  LIBELLES_STATUT_JALON,
  PRECISIONS_ECHEANCE,
  type StatutJalon,
} from "@/server/projet/constantes";

import depliant from "../../ConfirmationAction.module.css";
import { ETAT_INITIAL } from "../../etatFormulaire";
import { CorpsFormulaire } from "../../FormulaireAction";
import { neutraliser } from "../../format";
import type { EtatProjet } from "../socle/conclure";
import styles from "./Jalons.module.css";
import { champDeLErreur, erreursDeChamp, precisionConnue } from "./saisies";
import {
  soumettreCreationJalon,
  soumettreModificationJalon,
  soumettreStatutJalon,
} from "./soumissions";

const RETOUR = "/admin/projet/jalons";

export interface ValeursJalon {
  titre: string;
  description: string;
  commission: string;
  precision: string;
  jour: string;
  mois: string;
  periode: string;
}

interface PropsDepliant {
  ancre: string;
  libelle: string;
  precision?: string;
  couleur: CouleurCapsule;
  refuse: boolean;
  children: ReactNode;
}

function Depliant({ ancre, libelle, precision, couleur, refuse, children }: PropsDepliant) {
  const [ouvert, setOuvert] = useState(refuse);
  return (
    <details
      name="jalons"
      open={refuse || undefined}
      onToggle={({ currentTarget }) => setOuvert(currentTarget.open)}
      className={depliant.depliant}
    >
      <summary
        id={ancre}
        className={[
          capsule.capsule,
          capsule[couleur],
          capsule.s,
          capsule.point,
          depliant.commande,
        ].join(" ")}
        data-actif={ouvert || undefined}
      >
        <span className={capsule.libelle}>
          {libelle}
          {precision ? <span className="lecteur-seul"> {precision}</span> : null}
        </span>
        <Pastille icone="point" />
      </summary>
      <div className={depliant.panneau}>{children}</div>
    </details>
  );
}

interface PropsFormulaireJalon {
  /** Absent : création. */
  id?: string;
  initial: ValeursJalon;
  /** Commissions que ce compte peut donner ; valeur vide : transversal. */
  commissions: readonly OptionListe[];
}

export function FormulaireJalon({ id, initial, commissions }: PropsFormulaireJalon) {
  const ancre = id ? `modifier-${id}` : "nouveau-jalon";
  const [etat, soumettre, attente] = useActionState(
    id ? soumettreModificationJalon : soumettreCreationJalon,
    ETAT_INITIAL as EtatProjet,
    `${RETOUR}#${ancre}`,
  );
  const [suivi, setSuivi] = useState({ etat, version: 0 });
  if (suivi.etat !== etat) setSuivi({ etat, version: suivi.version + 1 });

  const valeurs = etat.listes
    ? (Object.fromEntries(
        Object.keys(initial).map((nom) => [nom, etat.valeurs?.[nom] ?? ""]),
      ) as unknown as ValeursJalon)
    : initial;
  const precision = precisionConnue(valeurs.precision);
  const erreur = (champ: string) => {
    const texte = erreursDeChamp(etat.erreurs, champ, precision);
    return texte ? neutraliser(texte) : undefined;
  };
  const pourBandeau = useMemo(
    () =>
      etat.erreurs
        ? {
            erreurs: Object.fromEntries(
              Object.entries(etat.erreurs).filter(([cle]) => champDeLErreur(cle, "JOUR") === null),
            ),
          }
        : etat,
    [etat],
  );

  return (
    <Depliant
      ancre={ancre}
      libelle={id ? "Modifier" : "Nouveau jalon"}
      precision={id ? `le jalon « ${initial.titre} »` : undefined}
      couleur={id ? "lilas" : "jaune"}
      refuse={etat.erreurs !== undefined}
    >
      <CorpsFormulaire
        etat={pourBandeau}
        soumettre={soumettre}
        attente={attente}
        retour={RETOUR}
        champs={id ? { id } : {}}
        envoyer={id ? "Enregistrer le jalon" : "Créer le jalon"}
        enCours="Enregistrement…"
      >
        <div className={styles.champs} key={suivi.version}>
          <Champ
            name="titre"
            label="Titre du jalon"
            required
            maxLength={150}
            defaultValue={valeurs.titre}
            erreur={erreur("titre")}
          />
          <ZoneTexte
            name="description"
            label="Description (facultative)"
            rows={3}
            maxLength={5000}
            defaultValue={valeurs.description}
            erreur={erreur("description")}
          />
          <ListeDeroulante
            name="commission"
            label="Commission"
            invite={null}
            options={commissions}
            defaultValue={valeurs.commission}
            erreur={erreur("commission")}
          />
          <div className={styles.calendrier}>
            <ChoixCapsules
              legende="Échéance"
              name="precision"
              options={PRECISIONS_ECHEANCE.map((p) => ({
                valeur: p,
                libelle: LIBELLES_PRECISION_ECHEANCE[p],
              }))}
              defaultValue={precision}
              erreur={erreur("precision")}
              requis
            />
            <Champ
              type="date"
              name="jour"
              label="Jour"
              className={styles.jour}
              defaultValue={valeurs.jour}
              erreur={erreur("jour")}
            />
            <Champ
              type="month"
              name="mois"
              label="Mois"
              aide="Année puis mois, par exemple 2027-11."
              className={styles.mois}
              defaultValue={valeurs.mois}
              erreur={erreur("mois")}
            />
            <Champ
              name="periode"
              label="Période"
              aide="Par exemple « J+15 »."
              maxLength={60}
              className={styles.periode}
              defaultValue={valeurs.periode}
              erreur={erreur("periode")}
            />
          </div>
        </div>
      </CorpsFormulaire>
    </Depliant>
  );
}

interface PropsStatut {
  id: string;
  titre: string;
  permis: readonly StatutJalon[];
}

export function ChangerStatutJalon({ id, titre, permis }: PropsStatut) {
  const ancre = `statut-${id}`;
  const [etat, soumettre, attente] = useActionState(
    soumettreStatutJalon,
    ETAT_INITIAL as EtatProjet,
    `${RETOUR}#${ancre}`,
  );
  return (
    <Depliant
      // Remonté à chaque nouveau statut : le dépliant se referme après la réussite.
      key={permis.join()}
      ancre={ancre}
      libelle="Changer le statut"
      precision={`du jalon « ${titre} »`}
      couleur="lilas"
      refuse={etat.erreurs !== undefined}
    >
      <CorpsFormulaire
        etat={etat}
        soumettre={soumettre}
        attente={attente}
        retour={RETOUR}
        champs={{ id }}
        envoyer="Enregistrer le statut"
        enCours="Enregistrement…"
      >
        <ChoixCapsules
          key={etat.valeurs?.statut}
          legende="Nouveau statut"
          name="statut"
          options={permis.map((s) => ({ valeur: s, libelle: LIBELLES_STATUT_JALON[s] }))}
          defaultValue={etat.valeurs?.statut}
          requis
        />
        {permis.includes("ANNULE") ? (
          <p>
            « Annulé » retire l’étape du suivi des échéances. Elle reste affichée dans la feuille de
            route.
          </p>
        ) : null}
      </CorpsFormulaire>
    </Depliant>
  );
}
