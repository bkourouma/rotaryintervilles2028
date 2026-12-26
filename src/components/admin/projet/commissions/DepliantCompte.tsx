"use client";

import { useActionState, useState } from "react";

import { Pastille } from "@/components/ui/Capsule";
import capsule from "@/components/ui/Capsule.module.css";
import { ChoixCapsules } from "@/components/ui/ChoixCapsules";
import { ListeDeroulante } from "@/components/ui/ListeDeroulante";
import { LIBELLES_ROLE_COMMISSION, ROLES_COMMISSION } from "@/server/projet/constantes";

import depliant from "../../ConfirmationAction.module.css";
import { type ActionFormulaire, ETAT_INITIAL } from "../../etatFormulaire";
import { CorpsFormulaire } from "../../FormulaireAction";

interface PropsDepliantCompte {
  action: ActionFormulaire;
  /** Unique dans la page. */
  ancre: string;
  libelle: string;
  retour: string;
  champs?: Record<string, string>;
  comptes: readonly { id: string; libelle: string }[];
  avecRole?: boolean;
  envoyer: string;
  /** Ce qui va se passer. */
  explication: string;
}

/** Choisir un compte puis confirmer : deux temps, sans JavaScript aussi. */
export function DepliantCompte({
  action,
  ancre,
  libelle,
  retour,
  champs,
  comptes,
  avecRole,
  envoyer,
  explication,
}: PropsDepliantCompte) {
  const [etat, soumettre, attente] = useActionState(action, ETAT_INITIAL, `${retour}#${ancre}`);
  const refuse = etat.erreurs !== undefined;
  const [ouvert, setOuvert] = useState(refuse);

  return (
    <details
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
        <span className={capsule.libelle}>{libelle}</span>
        <Pastille icone="point" />
      </summary>
      <div className={depliant.panneau}>
        <CorpsFormulaire
          etat={etat}
          soumettre={soumettre}
          attente={attente}
          retour={retour}
          champs={champs}
          envoyer={envoyer}
          enCours="Enregistrement…"
        >
          <p>{explication}</p>
          <ListeDeroulante
            label="Compte"
            name="compteId"
            required
            defaultValue={etat.valeurs?.compteId}
            options={comptes.map((c) => ({ valeur: c.id, libelle: c.libelle }))}
          />
          {avecRole ? (
            <ChoixCapsules
              key={etat.valeurs?.role}
              legende="Rôle dans la commission"
              name="role"
              requis
              options={[...ROLES_COMMISSION]
                .reverse()
                .map((r) => ({ valeur: r, libelle: LIBELLES_ROLE_COMMISSION[r] }))}
              defaultValue={etat.valeurs?.role ?? "MEMBRE"}
            />
          ) : null}
        </CorpsFormulaire>
      </div>
    </details>
  );
}
