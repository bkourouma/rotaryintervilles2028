// Recettes saisies à la main : une fiche par recette, avec ce que ce compte peut en faire.
import Link from "next/link";

import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import budget from "@/components/admin/finances/budget/Budget.module.css";
import { formatJour } from "@/components/admin/finances/rapports/presentation";
import { Marque } from "@/components/admin/Statut";
import { Montant } from "@/components/admin/Valeurs";
import { Capsule } from "@/components/ui/Capsule";
import type { VueRecette } from "@/server/budget/recettes";

import { annuler, supprimer, valider } from "./actions";
import {
  APPARENCES_RECETTE,
  controleValidation,
  empreinteRecette,
  LIBELLES_STATUT_RECETTE,
  lienModifier,
} from "./logique";
import styles from "./Recettes.module.css";

function Fiche({
  recette,
  gere,
  retour,
}: {
  recette: VueRecette;
  gere: boolean;
  retour: string;
}) {
  const { id, droits, annulation } = recette;
  const controle = controleValidation(recette, gere);
  const precision = `la recette «\u00A0${recette.libelle}\u00A0»`;
  const commandes =
    controle?.possible || droits.modifier || droits.supprimer || droits.annuler;
  return (
    <li className={`${budget.fiche} ${annulation ? styles.annulee : ""}`}>
      <h3 className={styles.titre}>{recette.libelle}</h3>
      <div className={budget.ligneInfos}>
        <span className={styles.montant}>
          <Montant valeur={recette.montantFcfa} />
        </span>
        <span>{recette.categorie}</span>
        <span>{formatJour(recette.date)}</span>
        <Marque {...APPARENCES_RECETTE[recette.statut]}>
          {LIBELLES_STATUT_RECETTE[recette.statut]}
        </Marque>
      </div>
      {annulation ? (
        <p>
          Annulée par {annulation.par.nom}. Motif{"\u00A0"}: {annulation.motif}
        </p>
      ) : null}
      <p className={budget.note}>
        Saisie par {recette.saisiePar.nom}.
        {recette.modifieePar
          ? ` Modifiée par ${recette.modifieePar.nom}.`
          : null}
        {recette.valideePar
          ? ` Validée par ${recette.valideePar.nom}.`
          : null}
      </p>
      {recette.depenseRemboursee ? (
        <Link
          href={`/admin/finances/depenses/${recette.depenseRemboursee.id}`}
          className={budget.lien}
        >
          Remboursement de «{"\u00A0"}
          {recette.depenseRemboursee.libelle}
          {"\u00A0"}»
        </Link>
      ) : null}
      {recette.documentId ? (
        <Link
          href={`/admin/documents/fiche/${recette.documentId}`}
          className={budget.lien}
        >
          Voir le justificatif
          <span className="lecteur-seul"> de {precision}</span>
        </Link>
      ) : (
        <p className={budget.note}>
          {recette.aJustificatif
            ? "Justificatif joint, que votre compte ne voit pas."
            : "Sans justificatif."}
        </p>
      )}
      {controle?.raison ? <p>{controle.raison}</p> : null}
      {commandes ? (
        <div className={budget.commandes}>
          {controle?.possible ? (
            <ConfirmationAction
              ancre={`valider-${id}`}
              libelle="Valider"
              precision={precision}
              action={valider}
              retour={retour}
              champs={{ recetteId: id, empreinte: empreinteRecette(recette) }}
              envoyer="Confirmer la validation"
              enCours="Validation"
            >
              <p>
                <Montant valeur={recette.montantFcfa} /> compteront dans les
                recettes réalisées. Ensuite, la recette ne se modifie plus et ne
                se supprime plus.
              </p>
            </ConfirmationAction>
          ) : null}
          {droits.modifier ? (
            <Capsule href={lienModifier(id)} couleur="lilas" taille="s">
              Modifier
              <span className="lecteur-seul"> {precision}</span>
            </Capsule>
          ) : null}
          {droits.supprimer ? (
            <ConfirmationAction
              ancre={`supprimer-${id}`}
              libelle="Supprimer"
              precision={precision}
              couleurLibelle="lilas"
              action={supprimer}
              retour={retour}
              champs={{ recetteId: id }}
              envoyer="Confirmer la suppression"
              enCours="Suppression"
              couleur="corail"
            >
              <p>La recette sera retirée de la liste, définitivement.</p>
            </ConfirmationAction>
          ) : null}
          {droits.annuler ? (
            <ConfirmationAction
              ancre={`annuler-${id}`}
              libelle="Annuler"
              precision={precision}
              couleurLibelle="lilas"
              action={annuler}
              retour={retour}
              champs={{ recetteId: id }}
              saisies={[
                {
                  nom: "motif",
                  label: "Motif de l’annulation",
                  lignes: 2,
                  required: true,
                  maxLength: 500,
                },
              ]}
              envoyer="Confirmer l’annulation"
              enCours="Annulation"
              couleur="corail"
            >
              <p>
                Définitif. La recette reste visible, barrée, et sort des recettes
                réalisées.
              </p>
            </ConfirmationAction>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

export function ListeRecettes({
  recettes,
  gere,
  retour,
}: {
  recettes: readonly VueRecette[];
  /** Le compte peut saisir et valider des recettes. */
  gere: boolean;
  retour: string;
}) {
  return (
    <ul className={budget.liste}>
      {recettes.map((recette) => (
        <Fiche key={recette.id} recette={recette} gere={gere} retour={retour} />
      ))}
    </ul>
  );
}
