import { Marque } from "@/components/admin/Statut";
import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import { LIBELLES_ROLE_COMMISSION } from "@/server/projet/constantes";
import type { MembreCommission } from "@/server/projet/appartenances";

import styles from "../bord/bord.module.css";
import { soumettreRetrait, soumettreRole } from "./soumissions";

/** Membres d’une commission ; `gestion` : commandes de l’administrateur. */
export function Membres({
  membres,
  commission,
  gestion,
  retour,
}: {
  membres: readonly MembreCommission[];
  commission: string;
  gestion: boolean;
  retour: string;
}) {
  return (
    <ul className={styles.liste}>
      {membres.map((m) => {
        const responsable = m.role === "RESPONSABLE";
        const champs = { compteId: m.compteId, commission };
        return (
          <li key={m.compteId} className={styles.ligne}>
            <p>{m.nom}</p>
            <div className={styles.rangee}>
              <Marque ton={responsable ? "jaune" : "eau"} signe={responsable ? "plus" : "egal"}>
                {LIBELLES_ROLE_COMMISSION[m.role]}
              </Marque>
              {gestion && m.actif === false ? (
                <Marque ton="barre" signe="barre">
                  Compte désactivé
                </Marque>
              ) : null}
            </div>
            {gestion && m.email ? <p>{m.email}</p> : null}
            {gestion ? (
              <div className={styles.rangee}>
                <ConfirmationAction
                  key={`role-${m.role}`}
                  ancre={`role-${m.compteId}`}
                  groupe="membre"
                  libelle={responsable ? "Passer membre" : "Nommer responsable"}
                  precision={`: ${m.nom}`}
                  couleurLibelle="lilas"
                  action={soumettreRole}
                  retour={retour}
                  champs={{ ...champs, role: responsable ? "MEMBRE" : "RESPONSABLE" }}
                  envoyer={responsable ? "Confirmer le rôle de membre" : "Confirmer la nomination"}
                  enCours="Enregistrement…"
                >
                  <p>
                    {responsable
                      ? "Ce compte ne pourra plus créer, modifier ni clore les activités de la commission."
                      : "Ce compte pourra créer, modifier et clore les activités de la commission."}
                  </p>
                </ConfirmationAction>
                <ConfirmationAction
                  ancre={`retirer-${m.compteId}`}
                  groupe="membre"
                  libelle="Retirer"
                  precision={`${m.nom} de la commission`}
                  couleurLibelle="lilas"
                  couleur="corail"
                  icone="croix"
                  action={soumettreRetrait}
                  retour={retour}
                  champs={champs}
                  envoyer="Confirmer le retrait"
                  enCours="Retrait…"
                >
                  <p>
                    Les activités confiées à ce compte lui restent attribuées, mais il ne les verra
                    plus.
                  </p>
                </ConfirmationAction>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
