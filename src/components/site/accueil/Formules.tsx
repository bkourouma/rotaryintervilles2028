import {
  reglementPossible,
  type ModePaiement,
  type Reglement,
} from "@/components/inscription/paiement/mode";
import { Capsule, type CouleurCapsule } from "@/components/ui/Capsule";
import { Lobe } from "@/components/ui/Lobe";
import { Texte } from "@/components/ui/Texte";
import { typographier } from "@/components/ui/Texte.typo";
import { Titre } from "@/components/ui/Titre";
import {
  COTISATION_CLUB_FCFA,
  MOYENS_PAIEMENT,
  formules,
  inclusionsCommunes,
  type CodeFormule,
} from "@/content/formules";
import { coordonneesReglement, type CoordonneeReglement } from "@/content/reglement";
import { formatFCFA } from "@/lib/format";

import styles from "./Formules.module.css";

const COULEURS: Record<CodeFormule, CouleurCapsule> = {
  PACK_GALA: "jaune",
  PACK_DEJEUNERS: "terre",
  SIMPLE: "lilas",
  ROTARACT: "jaune",
};

/** Le paiement en ligne n’est annoncé que s’il est ouvert. */
const PAIEMENT: Record<Reglement, string> = {
  "en-ligne": `${MOYENS_PAIEMENT}.`,
  coordonnees:
    "Après l’inscription, vous réglez aux coordonnées indiquées, puis vous déclarez votre versement. Le comité le vérifie.",
  "a-venir":
    "Le comité vous communiquera les coordonnées de règlement. Après votre versement, vous pourrez le déclarer.",
};

export function Formules({
  mode,
  coordonnees = coordonneesReglement,
}: {
  mode: ModePaiement;
  coordonnees?: readonly CoordonneeReglement[];
}) {
  return (
    <Lobe
      couleur="eau"
      rive="A"
      riveMiroir
      className={styles.section}
      aria-labelledby="titre-formules"
    >
      <div className={styles.haut}>
        <Titre niveau={2} id="titre-formules">
          Choisir sa formule
        </Titre>
        <ul role="list" className={styles.liste}>
          {formules.map((formule) => (
            <li key={formule.code} className={styles.offre}>
              <Capsule
                href="/inscription"
                couleur={COULEURS[formule.code]}
                className={styles.formule}
              >
                <span className={styles.ligne}>
                  <span>{formule.libelle} </span>
                  <span>{typographier(formatFCFA(formule.tarifFcfa))}</span>
                </span>
              </Capsule>
              <Texte className={styles.inclus}>
                {formule.inclusions.join(" + ")}
                {formule.remarque ? `. ${formule.remarque}.` : "."}
              </Texte>
            </li>
          ))}
        </ul>
        <div className={styles.commun}>
          <div className={styles.bloc}>
            <Titre niveau={3}>Pour tous les inscrits</Titre>
            <Texte>{inclusionsCommunes.join(" + ")}.</Texte>
          </div>
          <div className={styles.bloc}>
            <Titre niveau={3}>Paiement</Titre>
            <Texte>{PAIEMENT[reglementPossible(mode, coordonnees)]}</Texte>
          </div>
        </div>
      </div>
      <Lobe as="div" forme="droite" couleur="lilas" className={styles.club}>
        <div className={styles.clubTexte}>
          <Titre niveau={3} taille="m">
            Cotisation club
          </Titre>
          <p className={styles.montant}>{typographier(formatFCFA(COTISATION_CLUB_FCFA))}</p>
          <Texte>Taux unique par club.</Texte>
          <Capsule href="/inscription/club" taille="l" className={styles.inscrireClub}>
            Inscrire mon club
          </Capsule>
        </div>
      </Lobe>
    </Lobe>
  );
}
