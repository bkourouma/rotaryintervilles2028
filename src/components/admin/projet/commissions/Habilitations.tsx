import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import { Titre } from "@/components/ui/Titre";
import type { CompteProjet } from "@/server/projet/appartenances";

import styles from "../bord/bord.module.css";
import { nombreApprobateurs, partagerTresorerie } from "./affichage";
import { DepliantCompte } from "./DepliantCompte";
import { soumettreFinTresorerie, soumettreTresorerie } from "./soumissions";

/** Trésorerie des comptes. Pour l’administrateur seulement. */
export function Habilitations({
  comptes,
  retour,
}: {
  comptes: readonly CompteProjet[];
  retour: string;
}) {
  const { habilites, accordables } = partagerTresorerie(comptes);
  return (
    <section id="habilitations" aria-labelledby="titre-habilitations" className={styles.section}>
      <Titre niveau={2} taille="m" id="titre-habilitations">
        Habilitations de trésorerie
      </Titre>
      <p>
        La trésorerie permet de gérer le budget, d’approuver et de payer les dépenses. Elle est
        distincte de la commission Finances.
      </p>
      {nombreApprobateurs(comptes) < 2 ? (
        <p>
          <strong>
            Il faut au moins deux comptes (administrateur ou trésorerie) pour valider les dépenses.
          </strong>
        </p>
      ) : null}
      {habilites.length === 0 ? (
        <p>Aucun compte n’a la trésorerie.</p>
      ) : (
        <ul className={styles.liste}>
          {habilites.map((c) => (
            <li key={c.id} className={styles.ligne}>
              <p>
                {c.nom}
                {c.actif ? "" : " (compte désactivé)"}
              </p>
              <p>{c.email}</p>
              <div className={styles.rangee}>
                <ConfirmationAction
                  ancre={`tresorerie-${c.id}`}
                  groupe="tresorerie"
                  libelle="Retirer la trésorerie"
                  precision={`à ${c.nom}`}
                  couleurLibelle="lilas"
                  couleur="corail"
                  icone="croix"
                  action={soumettreFinTresorerie}
                  retour={retour}
                  champs={{ compteId: c.id }}
                  envoyer="Confirmer le retrait"
                  enCours="Retrait…"
                >
                  <p>Ce compte ne pourra plus gérer le budget ni approuver les dépenses.</p>
                </ConfirmationAction>
              </div>
            </li>
          ))}
        </ul>
      )}
      {accordables.length > 0 ? (
        <div className={styles.rangee}>
          <DepliantCompte
            key={habilites.length}
            action={soumettreTresorerie}
            ancre="accorder-tresorerie"
            libelle="Accorder la trésorerie"
            retour={retour}
            comptes={accordables.map((c) => ({ id: c.id, libelle: `${c.nom} (${c.email})` }))}
            envoyer="Confirmer l’habilitation"
            explication="Le compte choisi pourra gérer le budget, approuver et payer les dépenses."
          />
        </div>
      ) : null}
    </section>
  );
}
