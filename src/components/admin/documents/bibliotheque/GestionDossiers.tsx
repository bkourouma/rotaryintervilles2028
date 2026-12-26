import { ConfirmationAction } from "@/components/admin/ConfirmationAction";
import { accorder } from "@/components/admin/format";
import type { OptionListe } from "@/components/ui/ListeDeroulante";
import { Texte } from "@/components/ui/Texte";

import {
  creerDossierAction,
  renommerDossierAction,
  supprimerDossierAction,
} from "./actions";
import { lienEmplacement } from "./arbre";
import styles from "./Bibliotheque.module.css";
import { DeplacementDossier } from "./DeplacementDossier";

interface PropsGestion {
  espace: string;
  /** Absent à la racine de l’espace. */
  dossier?: {
    id: string;
    nom: string;
    parentId: string | null;
    droits: { modifier: boolean; supprimer: boolean };
    /** Vide à la vue de ce compte : ni sous-dossier ni document. */
    vide: boolean;
    suivent: { sousDossiers: number; documents: number };
    destinations: readonly OptionListe[];
  };
  creer: boolean;
}

/** Commandes sur les dossiers, chacune repliée. N’affiche que ce que le compte peut faire. */
export function GestionDossiers({ espace, dossier, creer }: PropsGestion) {
  const retour = lienEmplacement(espace, dossier?.id);
  const modifier = dossier?.droits.modifier ?? false;
  if (!creer && !modifier) return null;

  return (
    <section className={styles.gestion} aria-label="Gestion des dossiers">
      <div className={styles.commandes}>
        {creer ? (
          <ConfirmationAction
            ancre="creer"
            groupe="dossier"
            libelle={dossier ? "Nouveau sous-dossier" : "Nouveau dossier"}
            precision={dossier ? "dans ce dossier" : "dans cet espace"}
            couleurLibelle="lilas"
            action={creerDossierAction}
            retour={retour}
            champs={{ espace, parentId: dossier?.id ?? "" }}
            saisies={[
              {
                nom: "nom",
                label: "Nom du dossier",
                maxLength: 80,
                required: true,
              },
            ]}
            envoyer="Créer le dossier"
            enCours="Création…"
          />
        ) : null}
        {dossier && modifier ? (
          <>
            <ConfirmationAction
              ancre="renommer"
              groupe="dossier"
              libelle="Renommer"
              precision="ce dossier"
              couleurLibelle="lilas"
              action={renommerDossierAction}
              retour={retour}
              champs={{ id: dossier.id }}
              saisies={[
                {
                  nom: "nom",
                  label: "Nouveau nom",
                  maxLength: 80,
                  required: true,
                },
              ]}
              envoyer="Enregistrer le nom"
              enCours="Enregistrement…"
            >
              <Texte>{`Nom actuel\u00A0: « ${dossier.nom} ».`}</Texte>
            </ConfirmationAction>
            {dossier.destinations.length > 0 ? (
              <DeplacementDossier
                id={dossier.id}
                retour={retour}
                options={dossier.destinations}
                consequence={`Avec le dossier « ${dossier.nom} » seront déplacés ${accorder(dossier.suivent.sousDossiers, "sous-dossier")} et ${accorder(dossier.suivent.documents, "document")} que vous voyez. Les documents que vous ne voyez pas et ceux de la corbeille suivent aussi.`}
              />
            ) : null}
            {dossier.droits.supprimer ? (
              <ConfirmationAction
                ancre="supprimer"
                groupe="dossier"
                libelle="Supprimer"
                precision="ce dossier"
                couleurLibelle="lilas"
                action={supprimerDossierAction}
                retour={retour}
                champs={{
                  id: dossier.id,
                  parent: `${espace}|${dossier.parentId ?? ""}`,
                }}
                envoyer="Confirmer la suppression"
                enCours="Suppression…"
                couleur="corail"
                icone="croix"
              >
                <Texte>
                  {`Le dossier « ${dossier.nom} » sera supprimé définitivement. Il est vide\u00A0: aucun document ne sera mis à la corbeille. Ceux qui y étaient déjà reviendront à la racine de l’espace s’ils sont restaurés.`}
                </Texte>
              </ConfirmationAction>
            ) : null}
          </>
        ) : null}
      </div>
      {modifier && dossier && !dossier.droits.supprimer && !dossier.vide ? (
        <Texte>
          Ce dossier n’est pas vide : il ne peut pas être supprimé tant qu’il
          contient des sous-dossiers ou des documents.
        </Texte>
      ) : null}
    </section>
  );
}
