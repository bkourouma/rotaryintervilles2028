import type { Metadata } from "next";

import { BandeauResultat } from "@/components/admin/BandeauResultat";
import { soumettreChangement } from "@/components/admin/comptes/soumissions";
import { EnTetePage } from "@/components/admin/EnTetePage";
import { FormulaireAction } from "@/components/admin/FormulaireAction";
import { exigerCompte } from "@/components/admin/garde";
import { ListeFaits } from "@/components/ui/ListeFaits";
import { Texte } from "@/components/ui/Texte";
import { Titre } from "@/components/ui/Titre";
import {
  LONGUEUR_MAX_MOT_DE_PASSE,
  LONGUEUR_MIN_MOT_DE_PASSE,
} from "@/server/validation/comptes";
import { LIBELLES_ROLE_COMITE } from "@/server/validation/constantes";

import styles from "./page.module.css";

export const metadata: Metadata = { title: "Mon compte" };

const nouveau = {
  type: "password",
  autoComplete: "new-password",
  minLength: LONGUEUR_MIN_MOT_DE_PASSE,
  maxLength: LONGUEUR_MAX_MOT_DE_PASSE,
  required: true,
} as const;

export default async function PageMonCompte() {
  const compte = await exigerCompte();

  return (
    <>
      <EnTetePage titre="Mon compte" />
      <BandeauResultat />
      <div className={styles.page}>
        <ListeFaits
          faits={[
            { terme: "Nom", fait: compte.nom },
            { terme: "Rôle", fait: LIBELLES_ROLE_COMITE[compte.role] },
          ]}
        />
        <section aria-labelledby="titre-mot-de-passe" className={styles.section}>
          <Titre niveau={2} taille="s" id="titre-mot-de-passe">
            Changer mon mot de passe
          </Titre>
          <Texte>
            Vos sessions sur d’autres appareils seront coupées ; celle-ci reste ouverte.
          </Texte>
          <FormulaireAction
            action={soumettreChangement}
            retour="/admin/mon-compte"
            saisies={[
              {
                nom: "ancienMotDePasse",
                label: "Mot de passe actuel",
                type: "password",
                autoComplete: "current-password",
                required: true,
              },
              {
                ...nouveau,
                nom: "nouveauMotDePasse",
                label: "Nouveau mot de passe",
                aide: `${LONGUEUR_MIN_MOT_DE_PASSE} caractères au moins.`,
              },
              { ...nouveau, nom: "confirmation", label: "Confirmez le nouveau mot de passe" },
            ]}
            envoyer="Changer le mot de passe"
            enCours="Changement…"
          />
        </section>
      </div>
    </>
  );
}
