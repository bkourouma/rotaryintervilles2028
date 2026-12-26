import Link from "next/link";

import { messageChoix } from "@/components/inscription/commun/champs";
import { ChoixTuiles } from "@/components/ui/ChoixTuiles";
import { Texte } from "@/components/ui/Texte";
import type { TypeDossier } from "@/server/validation/constantes";
import {
  PARTICIPANTS_MAX_GROUPE,
  PARTICIPANTS_MIN_GROUPE,
} from "@/server/validation/inscription";

import type { PropsEtape } from "./champsEtape";
import styles from "./Parcours.module.css";

const OPTIONS = [
  {
    valeur: "INDIVIDUELLE",
    libelle: "Je m’inscris seul",
    tarif: "1 personne",
    detail: "Vos coordonnées, votre formule, puis votre séjour.",
  },
  {
    valeur: "GROUPE",
    libelle: "J’inscris un groupe",
    tarif: `${PARTICIPANTS_MIN_GROUPE} à ${PARTICIPANTS_MAX_GROUPE} personnes`,
    detail:
      "Conjoints, membres de mon club… Une seule personne paie pour tous. Préparez l’e-mail et le téléphone de chacun.",
  },
];

export function EtapePourQui({ saisie, erreurs, modifier }: PropsEtape) {
  return (
    <>
      <ChoixTuiles
        legende="Je choisis"
        name="type"
        options={OPTIONS}
        defaultValue={saisie.type}
        erreur={messageChoix(erreurs, "type", "type")}
        onChange={(evenement) => {
          const { value } = evenement.target as unknown as HTMLInputElement;
          modifier({ type: "choisirType", valeur: value as TypeDossier }, ["type"]);
        }}
      />
      <div className={styles.renvois}>
        <Texte taille="s">
          {"Déjà inscrit\u202F? "}
          <Link href="/inscription/suivi" className={styles.lien}>
            Retrouver mon inscription
          </Link>
        </Texte>
        <Texte taille="s">
          {"Cotisation de votre club\u202F? "}
          <Link href="/inscription/club" className={styles.lien}>
            Inscrire mon club
          </Link>
        </Texte>
      </div>
    </>
  );
}
